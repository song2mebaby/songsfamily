import { sb, $, esc, nl2br, uid, isAdmin, toast, openModal, closeModal, confirmBox, fmtDate, fmtDateTime } from './core.js';
import { renderComments } from './board.js';

const isOpen = (p) => !p.closed && (!p.closes_at || new Date(p.closes_at) > new Date());
const canManage = (p) => p.author_id === uid() || isAdmin();

export async function renderPolls(view, id) {
  if (id) return renderPollDetail(view, id);
  view.innerHTML = `
    <div class="page-head"><h2>설문</h2>
      <button type="button" class="btn primary" id="btnNew">설문 만들기</button></div>
    <ul class="board" id="list"><li class="muted">불러오는 중…</li></ul>`;
  $('#btnNew').onclick = () => editPoll();
  const [{ data, error }, { data: mine }] = await Promise.all([
    sb.from('polls').select('*').order('created_at', { ascending: false }),
    sb.from('poll_votes').select('poll_id'),
  ]);
  if (error) return toast(error.message, true);
  const voted = new Set((mine || []).map((v) => v.poll_id));
  $('#list').innerHTML = data.length
    ? data.map((p) => `<li><a href="#/polls/${esc(p.id)}">
        <span class="badge">${isOpen(p) ? '진행 중' : '마감'}</span>
        <span class="b-title">${esc(p.title)}</span>
        <span class="muted">${voted.has(p.id) ? '참여함' : isOpen(p) ? '<strong>미참여</strong>' : '미참여'}
          ${p.closes_at ? ' · 마감 ' + esc(fmtDateTime(p.closes_at)) : ''} · ${esc(p.author_name)}</span></a></li>`).join('')
    : '<li class="muted empty-row">설문이 없어요.</li>';
}

async function renderPollDetail(view, id) {
  const { data: p } = await sb.from('polls').select('*').eq('id', id).maybeSingle();
  if (!p) { view.innerHTML = '<p class="empty">설문을 찾을 수 없어요.</p>'; return; }
  const [{ data: opts }, { data: res }, { data: total }] = await Promise.all([
    sb.from('poll_options').select('*').eq('poll_id', id).order('sort'),
    sb.rpc('poll_results', { p_poll: id }),
    sb.rpc('poll_voter_count', { p_poll: id }),
  ]);
  const r = Object.fromEntries((res || []).map((x) => [x.option_id, x]));
  const voted = (res || []).some((x) => x.mine);
  const open = isOpen(p);
  const max = Math.max(1, ...(res || []).map((x) => x.votes));
  const type = p.multiple ? 'checkbox' : 'radio';

  view.innerHTML = `
    <p><a href="#/polls">← 목록</a></p>
    <article class="post">
      <header>
        <span class="badge">${open ? '진행 중' : '마감'}</span>
        <h2>${esc(p.title)}</h2>
        <p class="muted">${esc(p.author_name)} · ${esc(fmtDate(p.created_at))}
          ${p.closes_at ? ' · 마감 ' + esc(fmtDateTime(p.closes_at)) : ''}
          · ${p.multiple ? '복수 선택' : '단일 선택'} · ${p.anonymous ? '익명' : '실명'} · 참여 ${total || 0}명</p>
      </header>
      ${p.description ? `<div class="post-body">${nl2br(p.description)}</div>` : ''}
      <form id="voteForm">
        <fieldset><legend class="sr-only">선택지</legend>
        <ul class="poll-opts">
          ${(opts || []).map((o) => {
            const x = r[o.id] || { votes: 0 };
            return `<li>
              <label class="poll-opt">
                ${open ? `<input type="${type}" name="opt" value="${esc(o.id)}" ${x.mine ? 'checked' : ''}>` : ''}
                <span class="po-label">${esc(o.label)}</span>
                <span class="po-count">${x.votes}표</span>
                <span class="bar" aria-hidden="true"><span style="width:${(x.votes / max) * 100}%"></span></span>
              </label>
              ${x.voters?.length ? `<p class="voters muted">${x.voters.map(esc).join(', ')}</p>` : ''}
            </li>`;
          }).join('')}
        </ul></fieldset>
        ${open ? `<button type="submit" class="btn primary">${voted ? '다시 투표' : '투표하기'}</button>` : ''}
      </form>
      ${canManage(p) ? `<div class="actions">
        <button type="button" class="btn danger" id="del">삭제</button>
        ${open ? `<button type="button" class="btn" id="close">지금 마감</button>` : `<button type="button" class="btn" id="reopen">다시 열기</button>`}
      </div>` : ''}
    </article>
    <section class="comments-wrap" id="cmt"></section>`;

  $('#voteForm').onsubmit = async (e) => {
    e.preventDefault();
    const sel = [...e.target.querySelectorAll('[name=opt]:checked')].map((i) => i.value);
    if (!sel.length) return toast('선택지를 골라 주세요', true);
    const { error } = await sb.rpc('cast_vote', { p_poll: id, p_options: sel });
    if (error) return toast(error.message, true);
    toast('투표했어요');
    renderPollDetail(view, id);
  };
  if (canManage(p)) {
    $('#del').onclick = async () => {
      if (!confirmBox('설문을 삭제할까요? 투표 결과도 함께 지워져요.')) return;
      await sb.from('polls').delete().eq('id', id);
      location.hash = '#/polls';
    };
    const toggle = async (closed) => {
      const { error } = await sb.from('polls').update({ closed }).eq('id', id);
      if (error) return toast(error.message, true);
      renderPollDetail(view, id);
    };
    $('#close') && ($('#close').onclick = () => toggle(true));
    $('#reopen') && ($('#reopen').onclick = () => toggle(false));
  }
  renderComments($('#cmt'), 'poll', id);
}

function editPoll() {
  const body = openModal(`
    <form id="pf"><h2>설문 만들기</h2>
      <label>질문 <span class="req">(필수)</span><input type="text" name="title" required></label>
      <label>설명 <textarea name="description" rows="3"></textarea></label>
      <fieldset><legend>선택지 (2개 이상)</legend>
        <div id="optBox">
          <label><span class="sr-only">선택지 1</span><input type="text" name="o" placeholder="선택지 1"></label>
          <label><span class="sr-only">선택지 2</span><input type="text" name="o" placeholder="선택지 2"></label>
        </div>
        <button type="button" class="btn sm" id="addOpt">선택지 추가</button>
      </fieldset>
      <label class="check"><input type="checkbox" name="multiple"> 여러 개 선택 가능</label>
      <label class="check"><input type="checkbox" name="anonymous"> 익명 투표 (누가 어디에 투표했는지 숨김)</label>
      <label>마감 일시 (선택) <input type="datetime-local" name="closes_at"></label>
      <p class="msg" role="alert" id="pfMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="submit" class="btn primary">만들기</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelector('#addOpt').onclick = () => {
    const n = body.querySelectorAll('[name=o]').length + 1;
    const l = document.createElement('label');
    l.innerHTML = `<span class="sr-only">선택지 ${n}</span><input type="text" name="o" placeholder="선택지 ${n}">`;
    body.querySelector('#optBox').append(l);
    l.querySelector('input').focus();
  };
  body.querySelector('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const msg = body.querySelector('#pfMsg');
    const labels = [...f.querySelectorAll('[name=o]')].map((i) => i.value.trim()).filter(Boolean);
    if (!f.title.value.trim()) return (msg.textContent = '질문을 입력해 주세요.');
    if (labels.length < 2) return (msg.textContent = '선택지를 2개 이상 입력해 주세요.');
    const { data, error } = await sb.from('polls').insert({
      title: f.title.value.trim(),
      description: f.description.value.trim() || null,
      multiple: f.multiple.checked,
      anonymous: f.anonymous.checked,
      closes_at: f.closes_at.value ? new Date(f.closes_at.value).toISOString() : null,
    }).select('id');
    if (error) return (msg.textContent = error.message);
    const pid = data[0].id;
    const { error: e2 } = await sb.from('poll_options').insert(labels.map((label, i) => ({ poll_id: pid, label, sort: i })));
    if (e2) return (msg.textContent = e2.message);
    closeModal();
    location.hash = `#/polls/${pid}`;
  };
}
