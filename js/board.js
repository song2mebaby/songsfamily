import { sb, $, esc, nl2br, uid, isAdmin, toast, openModal, closeModal, confirmBox, fmtDate, fmtDateTime } from './core.js';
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
          <span class="b-title">${esc(n.title)}</span>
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
      <div class="post-body">${nl2br(n.body)}</div>
      ${canManage(n) || isAdmin() ? `<div class="actions">
        ${isAdmin() ? `<button type="button" class="btn" id="shortLink">짧은 링크 만들기</button>` : ''}
        ${canManage(n) ? `<button type="button" class="btn danger" id="del">삭제</button><button type="button" class="btn" id="edit">수정</button>` : ''}</div>` : ''}
    </article>
    <section class="comments-wrap" id="cmt"></section>`;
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
      <label>내용 <textarea name="body" rows="6">${esc(v.body)}</textarea></label>
      ${isAdmin() ? `<label class="check"><input type="checkbox" name="pinned" ${v.pinned ? 'checked' : ''}> 상단 고정</label>` : ''}
      <p class="msg" role="alert" id="nfMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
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
