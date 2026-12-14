import { sb, $, esc, nl2br, uid, isAdmin, toast, openModal, closeModal, confirmBox, fmtDate, fmtDateTime, resizeImage, openLightbox } from './core.js';

// ================= 본문 이미지 =================
// 본문에는 [[사진:경로]]로 저장하고, 보여줄 때 이미지로 바꿈 (비공개 버킷 board)
const IMG_RE = /\[\[사진:([^\]\s]+)\]\]/g;
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'heic', 'heif', 'avif'];
const imgPaths = (t) => [...(t || '').matchAll(IMG_RE)].map((m) => m[1]);

async function signBoard(paths) {
  if (!paths.length) return {};
  const { data } = await sb.storage.from('board').createSignedUrls(paths, 3600);
  const map = {};
  (data || []).forEach((d) => { if (d.signedUrl) map[d.path] = d.signedUrl; });
  return map;
}

// 본문 → HTML (글자는 이스케이프, 사진 자리는 이미지)
async function richBody(text, caption) {
  const urls = await signBoard(imgPaths(text));
  let out = '', last = 0, n = 0;
  for (const m of (text || '').matchAll(IMG_RE)) {
    out += nl2br(text.slice(last, m.index).replace(/^\n|\n$/g, ''));
    n += 1;
    const u = urls[m[1]];
    out += u
      ? `<figure class="post-img"><button type="button" class="img-zoom" data-src="${esc(u)}" aria-label="사진 ${n} 크게 보기"><img src="${esc(u)}" alt="${esc(caption)} 사진 ${n}" loading="lazy"></button></figure>`
      : `<p class="muted">(사진 ${n}을 불러오지 못했어요)</p>`;
    last = m.index + m[0].length;
  }
  return out + nl2br(text?.slice(last).replace(/^\n/, '') || '');
}

function bindZoom(root, caption) {
  root.querySelectorAll('.img-zoom').forEach((b) => (b.onclick = () => openLightbox(b.dataset.src, caption)));
}

async function uploadBoardImage(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'gif' || file.type === 'image/gif') throw new Error('GIF 파일은 올릴 수 없어요.');
  if (file.name.includes('.') && !IMG_EXT.includes(ext)) throw new Error(`지원하지 않는 형식이에요 (.${ext}).`);
  if (file.size > 10 * 1024 * 1024) throw new Error(`사진이 ${(file.size / 1024 / 1024).toFixed(1)}MB예요. 10MB 이하로 올려 주세요.`);
  const blob = await resizeImage(file, 1920, 0.8, 680);
  const path = `${uid()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from('board').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

// 글쓰기 창: 사진 버튼, 붙여넣기, 미리보기
function setupImageEditor(form) {
  const ta = form.body;
  const strip = form.querySelector('.img-strip');
  const file = form.querySelector('.img-file');
  const status = form.querySelector('.img-status');
  let urls = {};

  const refresh = async () => {
    const paths = imgPaths(ta.value);
    const need = paths.filter((p) => !urls[p]);
    if (need.length) Object.assign(urls, await signBoard(need));
    strip.innerHTML = paths.map((p, i) => `<li>
        ${urls[p] ? `<img src="${esc(urls[p])}" alt="사진 ${i + 1} 미리보기">` : '<span class="muted">…</span>'}
        <span class="n">사진 ${i + 1}</span>
        <button type="button" class="linkish sm" data-rm="${esc(p)}">빼기</button></li>`).join('');
    strip.hidden = !paths.length;
    strip.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => {
      ta.value = ta.value.replace(`[[사진:${b.dataset.rm}]]`, '').replace(/\n{3,}/g, '\n\n');
      refresh();
    }));
  };

  const insertFiles = async (files) => {
    files = [...files].filter(Boolean);
    if (!files.length) return;
    let ok = 0;
    for (const [i, f] of files.entries()) {
      status.textContent = `사진 올리는 중… (${i + 1}/${files.length})`;
      try {
        const path = await uploadBoardImage(f);
        const pos = ta.selectionStart ?? ta.value.length;
        const before = ta.value.slice(0, pos), after = ta.value.slice(pos);
        const tok = `${before && !before.endsWith('\n') ? '\n' : ''}[[사진:${path}]]\n`;
        ta.value = before + tok + after;
        ta.selectionStart = ta.selectionEnd = pos + tok.length;
        ok += 1;
      } catch (err) { toast(err.message, true); }
    }
    status.textContent = ok ? `사진 ${ok}장을 넣었어요.` : '';
    refresh();
  };

  form.querySelector('.img-add').onclick = () => file.click();
  file.onchange = () => { insertFiles(file.files); file.value = ''; };
  ta.addEventListener('paste', (e) => {
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) { e.preventDefault(); insertFiles(imgs); }
  });
  ta.addEventListener('input', () => { clearTimeout(ta._t); ta._t = setTimeout(refresh, 400); });
  refresh();
}
import { catLabel } from './dashboard.js';

const canManage = (row) => row.author_id === uid() || isAdmin();

// ================= 댓글 (공통) =================
export async function renderComments(container, type, id) {
  const { data, error } = await sb.from('comments').select('*').eq('target_type', type).eq('target_id', id).order('created_at');
  if (error) return (container.innerHTML = `<p class="msg">${esc(error.message)}</p>`);
  container.innerHTML = `
    <h3>댓글 <span class="muted">${data.length}</span></h3>
    <ul class="comments">
      ${data.map((c) => `<li>
        <div class="c-head"><strong>${esc(c.author_name)}</strong> <span class="muted">${esc(fmtDateTime(c.created_at))}</span>
          ${canManage(c) ? `<button type="button" class="linkish sm" data-del="${esc(c.id)}">삭제</button>` : ''}</div>
        <p>${nl2br(c.body)}</p></li>`).join('') || '<li class="muted">첫 댓글을 남겨 보세요.</li>'}
    </ul>
    <form class="c-form">
      <label class="sr-only" for="cBody">댓글 입력</label>
      <textarea id="cBody" name="body" rows="2" placeholder="의견을 남겨 주세요" required></textarea>
      <button type="submit" class="btn primary">등록</button>
    </form>`;
  container.querySelector('.c-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = e.target.body.value.trim();
    if (!body) return;
    const { error: err } = await sb.from('comments').insert({ target_type: type, target_id: id, body });
    if (err) return toast(err.message, true);
    renderComments(container, type, id);
  };
  container.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirmBox('댓글을 삭제할까요?')) return;
    await sb.from('comments').delete().eq('id', b.dataset.del);
    renderComments(container, type, id);
  }));
}

// ================= 공지·경조사 =================
export async function renderNotices(view, id) {
  if (id) return renderNoticeDetail(view, id);
  view.innerHTML = `
    <div class="page-head"><h2>공지·경조사</h2>
      <button type="button" class="btn primary" id="btnNew">글쓰기</button></div>
    <div class="filters" role="group" aria-label="분류">
      ${['all', 'notice', 'event', 'happy', 'sad'].map((c, i) => `<button type="button" class="chip" aria-pressed="${i === 0}" data-cat="${c}">${c === 'all' ? '전체' : catLabel(c)}</button>`).join('')}
    </div>
    <ul class="board" id="list"><li class="muted">불러오는 중…</li></ul>`;
  $('#btnNew').onclick = () => editNotice(null);

  const { data, error } = await sb.from('notices').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false });
  if (error) return toast(error.message, true);
  const draw = (cat) => {
    const rows = data.filter((n) => cat === 'all' || n.category === cat);
    $('#list').innerHTML = rows.length
      ? rows.map((n) => `<li${n.pinned ? ' class="pinned"' : ''}><a href="#/notices/${esc(n.id)}">
          <span class="badge c-${esc(n.category)}">${esc(catLabel(n.category))}</span>
          ${n.pinned ? '<span class="tag">고정</span>' : ''}
          <span class="b-title">${esc(n.title)}${imgPaths(n.body).length ? ' <span class="has-img" aria-label="사진 있음" title="사진 있음">📷</span>' : ''}</span>
          <span class="muted">${n.event_date ? '일시 ' + esc(fmtDate(n.event_date)) + ' · ' : ''}${esc(n.author_name)} · ${esc(fmtDate(n.created_at))}</span>
        </a></li>`).join('')
      : '<li class="muted empty-row">등록된 글이 없어요.</li>';
  };
  draw('all');
  view.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => {
    view.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    draw(b.dataset.cat);
  }));
}

async function renderNoticeDetail(view, id) {
  const { data: n, error } = await sb.from('notices').select('*').eq('id', id).maybeSingle();
  if (error || !n) { view.innerHTML = '<p class="empty">글을 찾을 수 없어요.</p>'; return; }
  view.innerHTML = `
    <p><a href="#/notices">← 목록</a></p>
    <article class="post">
      <header>
        <span class="badge c-${esc(n.category)}">${esc(catLabel(n.category))}</span>
        <h2>${esc(n.title)}</h2>
        <p class="muted">${esc(n.author_name)} · ${esc(fmtDateTime(n.created_at))}</p>
      </header>
      ${n.event_date || n.event_place ? `<dl class="kv box">
        ${n.event_date ? `<dt>일시</dt><dd>${esc(fmtDate(n.event_date))} ${esc(n.event_time || '')}</dd>` : ''}
        ${n.event_place ? `<dt>장소</dt><dd>${esc(n.event_place)}</dd>` : ''}</dl>` : ''}
      <div class="post-body" id="nBody"><p class="muted">불러오는 중…</p></div>
      ${canManage(n) || isAdmin() ? `<div class="actions">
        ${isAdmin() ? `<button type="button" class="btn" id="shortLink">짧은 링크 만들기</button>` : ''}
        ${canManage(n) ? `<button type="button" class="btn danger" id="del">삭제</button><button type="button" class="btn" id="edit">수정</button>` : ''}</div>` : ''}
    </article>
    <section class="comments-wrap" id="cmt"></section>`;
  $('#nBody').innerHTML = await richBody(n.body, n.title);
  bindZoom($('#nBody'), n.title);
  $('#shortLink')?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true; b.textContent = '만드는 중…';
    try {
      const { makeShortLink } = await import('./admin.js');
      const url = await makeShortLink(location.origin + location.pathname + '#/notices/' + id, n.title);
      try { await navigator.clipboard.writeText(url); } catch { /* 무시 */ }
      toast(`${url} 복사했어요`);
      b.textContent = url;
    } catch (err) { toast(err.message, true); b.textContent = '짧은 링크 만들기'; b.disabled = false; }
  });
  if (canManage(n)) {
    $('#edit').onclick = () => editNotice(n);
    $('#del').onclick = async () => {
      if (!confirmBox('이 글을 삭제할까요?')) return;
      const { error: e } = await sb.from('notices').delete().eq('id', id);
      if (e) return toast(e.message, true);
      // 글에 넣었던 사진 파일도 지움 (저장소 용량 절약)
      const paths = imgPaths(n.body);
      if (paths.length) await sb.storage.from('board').remove(paths);
      location.hash = '#/notices';
    };
  }
  renderComments($('#cmt'), 'notice', id);
}

function editNotice(n) {
  const v = n || { category: 'notice' };
  const body = openModal(`
    <form id="nf">
      <h2>${n ? '글 수정' : '공지·경조사 등록'}</h2>
      <label>분류 <select name="category">
        ${['notice', 'event', 'happy', 'sad'].map((c) => `<option value="${c}" ${v.category === c ? 'selected' : ''}>${catLabel(c)}</option>`).join('')}
      </select></label>
      <label>제목 <span class="req">(필수)</span><input type="text" name="title" required value="${esc(v.title)}"></label>
      <div class="grid2">
        <label>행사 날짜 <input type="date" name="event_date" value="${esc(v.event_date)}"></label>
        <label>시간 <input type="text" name="event_time" placeholder="예: 오후 1시" value="${esc(v.event_time)}"></label>
      </div>
      <label>장소 <input type="text" name="event_place" value="${esc(v.event_place)}"></label>
      <label for="nfBody">내용</label>
      <div class="img-tools">
        <button type="button" class="btn sm img-add">📷 사진 넣기</button>
        <span class="muted sm">글 사이 원하는 곳에 커서를 두고 누르세요. 사진을 복사해 붙여넣어도 돼요.</span>
        <input type="file" class="img-file" accept="image/*" multiple hidden>
      </div>
      <textarea id="nfBody" name="body" rows="8">${esc(v.body)}</textarea>
      <p class="muted sm img-status" aria-live="polite"></p>
      <ul class="img-strip" hidden></ul>
      ${isAdmin() ? `<label class="check"><input type="checkbox" name="pinned" ${v.pinned ? 'checked' : ''}> 상단 고정</label>` : ''}
      <p class="msg" role="alert" id="nfMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  setupImageEditor(body.querySelector('#nf'));
  body.querySelector('#nf').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.title.value.trim()) { $('#nfMsg').textContent = '제목을 입력해 주세요.'; return f.title.focus(); }
    const row = {
      category: f.category.value, title: f.title.value.trim(), body: f.body.value.trim() || null,
      event_date: f.event_date.value || null, event_time: f.event_time.value.trim() || null,
      event_place: f.event_place.value.trim() || null,
    };
    if (isAdmin()) row.pinned = f.pinned.checked;
    const { data, error } = n
      ? await sb.from('notices').update(row).eq('id', n.id).select('id')
      : await sb.from('notices').insert(row).select('id');
    if (error) { $('#nfMsg').textContent = error.message; return; }
    // 수정하면서 본문에서 뺀 사진 파일은 지움
    if (n) {
      const keep = new Set(imgPaths(row.body));
      const gone = imgPaths(n.body).filter((x) => !keep.has(x));
      if (gone.length) await sb.storage.from('board').remove(gone);
    }
    closeModal();
    toast('저장했어요');
    const nid = data[0].id;
    if (location.hash === `#/notices/${nid}`) renderNotices($('#view'), nid);
    else location.hash = `#/notices/${nid}`;
  };
}

// ================= 논의 안건 =================
export async function renderIssues(view, id) {
  if (id) return renderIssueDetail(view, id);
  view.innerHTML = `
    <div class="page-head"><h2>논의</h2>
      <button type="button" class="btn primary" id="btnNew">안건 올리기</button></div>
    <div class="filters" role="group" aria-label="상태">
      <button type="button" class="chip" aria-pressed="true" data-st="open">진행 중</button>
      <button type="button" class="chip" aria-pressed="false" data-st="closed">종료</button>
    </div>
    <ul class="board" id="list"><li class="muted">불러오는 중…</li></ul>`;
  $('#btnNew').onclick = () => editIssue(null);
  const [{ data, error }, { data: cmts }] = await Promise.all([
    sb.from('issues').select('*').order('created_at', { ascending: false }),
    sb.from('comments').select('target_id').eq('target_type', 'issue'),
  ]);
  if (error) return toast(error.message, true);
  const cnt = {};
  (cmts || []).forEach((c) => (cnt[c.target_id] = (cnt[c.target_id] || 0) + 1));
  const draw = (st) => {
    const rows = data.filter((i) => i.status === st);
    $('#list').innerHTML = rows.length
      ? rows.map((i) => `<li><a href="#/issues/${esc(i.id)}">
          <span class="b-title">${esc(i.title)}</span>
          <span class="muted">${esc(i.author_name)} · ${esc(fmtDate(i.created_at))} · 댓글 ${cnt[i.id] || 0}</span></a></li>`).join('')
      : '<li class="muted empty-row">안건이 없어요.</li>';
  };
  draw('open');
  view.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => {
    view.querySelectorAll('[data-st]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    draw(b.dataset.st);
  }));
}

async function renderIssueDetail(view, id) {
  const { data: i } = await sb.from('issues').select('*').eq('id', id).maybeSingle();
  if (!i) { view.innerHTML = '<p class="empty">안건을 찾을 수 없어요.</p>'; return; }
  view.innerHTML = `
    <p><a href="#/issues">← 목록</a></p>
    <article class="post">
      <header>
        <span class="badge">${i.status === 'open' ? '진행 중' : '종료'}</span>
        <h2>${esc(i.title)}</h2>
        <p class="muted">${esc(i.author_name)} · ${esc(fmtDateTime(i.created_at))}</p>
      </header>
      <div class="post-body">${nl2br(i.body)}</div>
      ${i.conclusion ? `<div class="note"><strong>결론</strong><br>${nl2br(i.conclusion)}</div>` : ''}
      ${canManage(i) ? `<div class="actions">
        <button type="button" class="btn danger" id="del">삭제</button>
        <button type="button" class="btn" id="edit">수정</button>
        <button type="button" class="btn primary" id="toggle">${i.status === 'open' ? '결론 내고 종료' : '다시 열기'}</button></div>` : ''}
    </article>
    <section class="comments-wrap" id="cmt"></section>`;
  if (canManage(i)) {
    $('#edit').onclick = () => editIssue(i);
    $('#del').onclick = async () => {
      if (!confirmBox('이 안건을 삭제할까요?')) return;
      await sb.from('issues').delete().eq('id', id);
      location.hash = '#/issues';
    };
    $('#toggle').onclick = () => (i.status === 'open' ? closeIssue(i) : updIssue(i.id, { status: 'open' }));
  }
  renderComments($('#cmt'), 'issue', id);
}

async function updIssue(id, row) {
  const { error } = await sb.from('issues').update(row).eq('id', id);
  if (error) return toast(error.message, true);
  closeModal();
  renderIssues($('#view'), id);
}

function closeIssue(i) {
  const body = openModal(`
    <form id="cf"><h2>안건 종료</h2>
      <label>결론 (선택) <textarea name="conclusion" rows="4">${esc(i.conclusion)}</textarea></label>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">종료</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelector('#cf').onsubmit = (e) => {
    e.preventDefault();
    updIssue(i.id, { status: 'closed', conclusion: e.target.conclusion.value.trim() || null });
  };
}

function editIssue(i) {
  const body = openModal(`
    <form id="if"><h2>${i ? '안건 수정' : '안건 올리기'}</h2>
      <label>제목 <span class="req">(필수)</span><input type="text" name="title" required value="${esc(i?.title)}"></label>
      <label>내용 <textarea name="body" rows="6">${esc(i?.body)}</textarea></label>
      <p class="msg" role="alert" id="ifMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelector('#if').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.title.value.trim()) { $('#ifMsg').textContent = '제목을 입력해 주세요.'; return; }
    const row = { title: f.title.value.trim(), body: f.body.value.trim() || null };
    const { data, error } = i
      ? await sb.from('issues').update(row).eq('id', i.id).select('id')
      : await sb.from('issues').insert(row).select('id');
    if (error) { $('#ifMsg').textContent = error.message; return; }
    closeModal();
    const nid = data[0].id;
    if (location.hash === `#/issues/${nid}`) renderIssues($('#view'), nid);
    else location.hash = `#/issues/${nid}`;
  };
}
