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
import { pollFieldsHtml, bindPollFields, readPollFields, createPoll, renderPollBox, pollIsOpen } from './polls.js';

const canManage = (row) => row.author_id === uid() || isAdmin();
const NEW_DAYS = 3; // 올린 지 3일 이내면 N 표시
const isNew = (row) => row.author_id !== uid() && Date.now() - new Date(row.created_at) < NEW_DAYS * 864e5;
const EVENT_CATS = ['event', 'happy', 'sad'];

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

// ================= 공감 ❤️ =================
async function renderReact(box, type, id) {
  const { data } = await sb.from('reactions').select('user_id').eq('target_type', type).eq('target_id', id);
  const n = (data || []).length;
  const mine = (data || []).some((r) => r.user_id === uid());
  box.innerHTML = `<button type="button" class="btn react" aria-pressed="${mine}">
    <span aria-hidden="true">${mine ? '❤️' : '🤍'}</span> 공감 <span class="n">${n}</span></button>`;
  const b = box.querySelector('button');
  b.onclick = async () => {
    b.disabled = true;
    const q = sb.from('reactions');
    const { error } = mine
      ? await q.delete().eq('target_type', type).eq('target_id', id).eq('user_id', uid())
      : await q.insert({ target_type: type, target_id: id });
    if (error) toast(error.message, true);
    renderReact(box, type, id);
  };
}

// ================= 게시판 목록 (공지·자유·경조사·논의 통합) =================
const FILTERS = [
  ['all', '전체'], ['notice', '공지'], ['free', '자유'], ['family', '경조사'], ['issue', '논의'],
];
const matchCat = (row, f) => f === 'all' || row.kind === f || (f === 'family' && EVENT_CATS.includes(row.kind));

export async function renderBoard(view, filter) {
  if (!FILTERS.some(([k]) => k === filter)) filter = 'all';
  view.innerHTML = `
    <div class="page-head"><h2>게시판</h2>
      <button type="button" class="btn primary" id="btnNew">글쓰기</button></div>
    <div class="filters" role="group" aria-label="말머리">
      ${FILTERS.map(([k, l]) => `<button type="button" class="chip" aria-pressed="${k === filter}" data-f="${k}">${l}</button>`).join('')}
    </div>
    <ul class="board" id="list"><li class="muted">불러오는 중…</li></ul>`;
  $('#btnNew').onclick = () => (filter === 'issue' ? editIssue(null) : editNotice(null, filter === 'all' || filter === 'family' ? null : filter));

  const [nt, is, cm, rc, pl] = await Promise.all([
    sb.from('notices').select('id,category,title,body,event_date,pinned,author_id,author_name,created_at'),
    sb.from('issues').select('id,title,body,status,author_id,author_name,created_at'),
    sb.from('comments').select('target_type,target_id').in('target_type', ['notice', 'issue']),
    sb.from('reactions').select('target_type,target_id'),
    sb.from('polls').select('issue_id,closed,closes_at').not('issue_id', 'is', null),
  ]);
  if (nt.error || is.error) return toast((nt.error || is.error).message, true);
  const count = (rows) => {
    const m = {};
    (rows || []).forEach((r) => { const k = r.target_type + ':' + r.target_id; m[k] = (m[k] || 0) + 1; });
    return m;
  };
  const cmts = count(cm.data), hearts = count(rc.data);
  const polls = Object.fromEntries((pl.data || []).map((p) => [p.issue_id, p]));

  const rows = [
    ...nt.data.map((n) => ({ ...n, kind: n.category, type: 'notice', href: `#/notices/${n.id}` })),
    ...is.data.map((i) => ({ ...i, kind: 'issue', type: 'issue', pinned: false, href: `#/issues/${i.id}` })),
  ].sort((a, b) => (b.pinned - a.pinned) || (new Date(b.created_at) - new Date(a.created_at)));

  const item = (r) => {
    const k = r.type + ':' + r.id;
    const poll = polls[r.id];
    const meta = [
      r.event_date ? '일시 ' + esc(fmtDate(r.event_date)) : '',
      esc(r.author_name), esc(fmtDate(r.created_at)),
      cmts[k] ? `댓글 ${cmts[k]}` : '', hearts[k] ? `❤️ ${hearts[k]}` : '',
    ].filter(Boolean).join(' · ');
    return `<li${r.pinned ? ' class="pinned"' : ''}><a href="${esc(r.href)}">
      <span class="badge c-${esc(r.kind)}">${esc(catLabel(r.kind))}</span>
      ${r.pinned ? '<span class="tag">고정</span>' : ''}
      ${r.kind === 'issue' && r.status === 'closed' ? '<span class="tag">종료</span>' : ''}
      ${poll ? `<span class="tag">${pollIsOpen(poll) ? '설문 진행 중' : '설문 마감'}</span>` : ''}
      <span class="b-title">${esc(r.title)}${imgPaths(r.body).length ? ' <span class="has-img" aria-label="사진 있음" title="사진 있음">📷</span>' : ''}${isNew(r) ? ' <span class="new" aria-label="새 글">N</span>' : ''}</span>
      <span class="muted">${meta}</span></a></li>`;
  };
  const draw = (f) => {
    const list = rows.filter((r) => matchCat(r, f));
    $('#list').innerHTML = list.length ? list.map(item).join('') : '<li class="muted empty-row">등록된 글이 없어요.</li>';
  };
  draw(filter);
  view.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => {
    filter = b.dataset.f;
    view.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    history.replaceState(null, '', `#/board/${filter}`);
    draw(filter);
  }));
}

// 예전 주소(#/notices, #/issues)는 목록이면 게시판으로
export async function renderNotices(view, id) {
  if (!id) return location.replace('#/board');
  return renderNoticeDetail(view, id);
}
export async function renderIssues(view, id) {
  if (!id) return location.replace('#/board/issue');
  return renderIssueDetail(view, id);
}

// ================= 일반 글 (공지·자유·경조사) =================
async function renderNoticeDetail(view, id) {
  const { data: n, error } = await sb.from('notices').select('*').eq('id', id).maybeSingle();
  if (error || !n) { view.innerHTML = '<p class="empty">글을 찾을 수 없어요.</p>'; return; }
  const back = n.category === 'notice' || n.category === 'free' ? n.category : 'family';
  view.innerHTML = `
    <p><a href="#/board/${back}">← 목록</a></p>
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
      <div class="post-foot">
        <div id="react"></div>
        ${canManage(n) || isAdmin() ? `<div class="actions">
          ${isAdmin() ? `<button type="button" class="btn" id="shortLink">짧은 링크 만들기</button>` : ''}
          ${canManage(n) ? `<button type="button" class="btn danger" id="del">삭제</button><button type="button" class="btn" id="edit">수정</button>` : ''}</div>` : ''}
      </div>
    </article>
    <section class="comments-wrap" id="cmt"></section>`;
  $('#nBody').innerHTML = await richBody(n.body, n.title);
  bindZoom($('#nBody'), n.title);
  renderReact($('#react'), 'notice', id);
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
      location.hash = `#/board/${back}`;
    };
  }
  renderComments($('#cmt'), 'notice', id);
}

// 말머리 선택지 (논의를 고르면 논의 글쓰기 창으로 바뀜)
const catOptions = (cur, withIssue) => [
  ...(isAdmin() || cur === 'notice' ? ['notice'] : []), 'free', 'event', 'happy', 'sad', ...(withIssue ? ['issue'] : []),
].map((c) => `<option value="${c}" ${cur === c ? 'selected' : ''}>${catLabel(c)}</option>`).join('');

const imgToolsHtml = (taId, value, rows = 8) => `
  <label for="${taId}">내용</label>
  <div class="img-tools">
    <button type="button" class="btn sm img-add">📷 사진 넣기</button>
    <span class="muted sm">글 사이 원하는 곳에 커서를 두고 누르세요. 사진을 복사해 붙여넣어도 돼요.</span>
    <input type="file" class="img-file" accept="image/*" multiple hidden>
  </div>
  <textarea id="${taId}" name="body" rows="${rows}">${esc(value)}</textarea>
  <p class="muted sm img-status" aria-live="polite"></p>
  <ul class="img-strip" hidden></ul>`;

// 수정 때 본문에서 뺀 사진 파일, 취소한 새 글의 사진 파일 정리
async function removeImgs(paths) { if (paths.length) await sb.storage.from('board').remove(paths); }

function editNotice(n, presetCat, carry = {}) {
  const v = n || { category: presetCat || 'free', title: carry.title, body: carry.body };
  const body = openModal(`
    <form id="nf">
      <h2>${n ? '글 수정' : '글쓰기'}</h2>
      <label>말머리 <select name="category">${catOptions(v.category, !n)}</select></label>
      <label>제목 <span class="req">(필수)</span><input type="text" name="title" required value="${esc(v.title)}"></label>
      <div class="ev-fields">
        <div class="grid2">
          <label>행사 날짜 <input type="date" name="event_date" value="${esc(v.event_date)}"></label>
          <label>시간 <input type="text" name="event_time" placeholder="예: 오후 1시" value="${esc(v.event_time)}"></label>
        </div>
        <label>장소 <input type="text" name="event_place" value="${esc(v.event_place)}"></label>
      </div>
      ${imgToolsHtml('nfBody', v.body)}
      ${isAdmin() ? `<label class="check"><input type="checkbox" name="pinned" ${v.pinned ? 'checked' : ''}> 상단 고정</label>` : ''}
      <p class="msg" role="alert" id="nfMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`);
  const form = body.querySelector('#nf');
  const evBox = form.querySelector('.ev-fields');
  const syncCat = () => { evBox.hidden = !EVENT_CATS.includes(form.category.value); };
  form.category.onchange = () => {
    if (form.category.value === 'issue') {
      closeModal();
      return editIssue(null, { title: form.title.value, body: form.body.value });
    }
    syncCat();
  };
  syncCat();
  body.querySelector('[data-x]').onclick = closeModal;
  setupImageEditor(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.title.value.trim()) { $('#nfMsg').textContent = '제목을 입력해 주세요.'; return f.title.focus(); }
    const ev = EVENT_CATS.includes(f.category.value);
    const row = {
      category: f.category.value, title: f.title.value.trim(), body: f.body.value.trim() || null,
      event_date: ev ? f.event_date.value || null : null,
      event_time: ev ? f.event_time.value.trim() || null : null,
      event_place: ev ? f.event_place.value.trim() || null : null,
    };
    if (isAdmin()) row.pinned = f.pinned.checked;
    const { data, error } = n
      ? await sb.from('notices').update(row).eq('id', n.id).select('id')
      : await sb.from('notices').insert(row).select('id');
    if (error) { $('#nfMsg').textContent = error.message; return; }
    if (n) {
      const keep = new Set(imgPaths(row.body));
      await removeImgs(imgPaths(n.body).filter((x) => !keep.has(x)));
    }
    closeModal();
    toast('저장했어요');
    const nid = data[0].id;
    if (location.hash === `#/notices/${nid}`) renderNoticeDetail($('#view'), nid);
    else location.hash = `#/notices/${nid}`;
  };
}

// ================= 논의 (설문 붙이기 가능) =================
async function renderIssueDetail(view, id) {
  const { data: i } = await sb.from('issues').select('*').eq('id', id).maybeSingle();
  if (!i) { view.innerHTML = '<p class="empty">안건을 찾을 수 없어요.</p>'; return; }
  view.innerHTML = `
    <p><a href="#/board/issue">← 목록</a></p>
    <article class="post">
      <header>
        <span class="badge c-issue">논의</span> <span class="tag">${i.status === 'open' ? '진행 중' : '종료'}</span>
        <h2>${esc(i.title)}</h2>
        <p class="muted">${esc(i.author_name)} · ${esc(fmtDateTime(i.created_at))}</p>
      </header>
      <div class="post-body" id="iBody"><p class="muted">불러오는 중…</p></div>
      <section class="poll-box" id="poll" hidden></section>
      ${i.conclusion ? `<div class="note"><strong>결론</strong><br>${nl2br(i.conclusion)}</div>` : ''}
      <div class="post-foot">
        <div id="react"></div>
        ${canManage(i) ? `<div class="actions">
          <button type="button" class="btn danger" id="del">삭제</button>
          <button type="button" class="btn" id="edit">수정</button>
          <button type="button" class="btn primary" id="toggle">${i.status === 'open' ? '결론 내고 종료' : '다시 열기'}</button></div>` : ''}
      </div>
    </article>
    <section class="comments-wrap" id="cmt"></section>`;
  $('#iBody').innerHTML = await richBody(i.body, i.title);
  bindZoom($('#iBody'), i.title);
  renderPollBox($('#poll'), id);
  renderReact($('#react'), 'issue', id);
  if (canManage(i)) {
    $('#edit').onclick = async () => {
      const { data: p } = await sb.from('polls').select('id').eq('issue_id', id).maybeSingle();
      editIssue(i, null, !!p);
    };
    $('#del').onclick = async () => {
      if (!confirmBox('이 안건을 삭제할까요? 붙어 있는 설문과 투표 결과도 함께 지워져요.')) return;
      const { error } = await sb.from('issues').delete().eq('id', id);
      if (error) return toast(error.message, true);
      await removeImgs(imgPaths(i.body));
      location.hash = '#/board/issue';
    };
    $('#toggle').onclick = () => (i.status === 'open' ? closeIssue(i) : updIssue(i.id, { status: 'open' }));
  }
  renderComments($('#cmt'), 'issue', id);
}

async function updIssue(id, row) {
  const { error } = await sb.from('issues').update(row).eq('id', id);
  if (error) return toast(error.message, true);
  closeModal();
  renderIssueDetail($('#view'), id);
}

function closeIssue(i) {
  const body = openModal(`
    <form id="cf"><h2>안건 종료</h2>
      <label>결론 (선택) <textarea name="conclusion" rows="4">${esc(i.conclusion)}</textarea></label>
      <p class="muted sm">붙어 있는 설문도 함께 마감돼요.</p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">종료</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelector('#cf').onsubmit = async (e) => {
    e.preventDefault();
    await sb.from('polls').update({ closed: true }).eq('issue_id', i.id);
    updIssue(i.id, { status: 'closed', conclusion: e.target.conclusion.value.trim() || null });
  };
}

function editIssue(i, carry = {}, hasPoll = false) {
  const v = i || { title: carry?.title, body: carry?.body };
  const body = openModal(`
    <form id="if"><h2>${i ? '안건 수정' : '글쓰기'}</h2>
      ${i ? '' : `<label>말머리 <select name="category">${catOptions('issue', true)}</select></label>`}
      <label>제목 <span class="req">(필수)</span><input type="text" name="title" required value="${esc(v.title)}"></label>
      ${imgToolsHtml('ifBody', v.body, 6)}
      ${hasPoll ? '<p class="muted sm">설문은 이미 붙어 있어요. 선택지를 바꾸려면 안건을 새로 올려 주세요.</p>' : pollFieldsHtml()}
      <p class="msg" role="alert" id="ifMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`);
  const form = body.querySelector('#if');
  body.querySelector('[data-x]').onclick = closeModal;
  if (!i) form.category.onchange = () => {
    if (form.category.value === 'issue') return;
    const cat = form.category.value;
    closeModal();
    editNotice(null, cat, { title: form.title.value, body: form.body.value });
  };
  if (!hasPoll) bindPollFields(form);
  setupImageEditor(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const msg = $('#ifMsg');
    if (!f.title.value.trim()) { msg.textContent = '제목을 입력해 주세요.'; return; }
    let poll = null;
    try { poll = hasPoll ? null : readPollFields(f); } catch (err) { msg.textContent = err.message; return; }
    const row = { title: f.title.value.trim(), body: f.body.value.trim() || null };
    const { data, error } = i
      ? await sb.from('issues').update(row).eq('id', i.id).select('id')
      : await sb.from('issues').insert(row).select('id');
    if (error) { msg.textContent = error.message; return; }
    const nid = data[0].id;
    if (poll) {
      try { await createPoll(nid, poll); } catch (err) { toast('글은 저장했지만 설문을 만들지 못했어요: ' + err.message, true); }
    }
    if (i) {
      const keep = new Set(imgPaths(row.body));
      await removeImgs(imgPaths(i.body).filter((x) => !keep.has(x)));
    }
    closeModal();
    toast('저장했어요');
    if (location.hash === `#/issues/${nid}`) renderIssueDetail($('#view'), nid);
    else location.hash = `#/issues/${nid}`;
  };
}
