import { sb, $, esc, uid, isAdmin, toast, confirmBox, fmtDateTime } from './core.js';

// 설문은 논의 글에 붙는 기능 (polls.issue_id)
const isOpen = (p) => !p.closed && (!p.closes_at || new Date(p.closes_at) > new Date());
const canManage = (p) => p.author_id === uid() || isAdmin();
export const pollIsOpen = isOpen;

// 예전 설문 주소(#/polls, #/polls/:id)는 게시판·해당 논의 글로 보냄
export async function renderPolls(view, id) {
  if (!id) { location.replace('#/board/issue'); return; }
  const { data } = await sb.from('polls').select('issue_id').eq('id', id).maybeSingle();
  location.replace(data?.issue_id ? `#/issues/${data.issue_id}` : '#/board/issue');
}

// ---------- 글쓰기 창 안의 설문 입력칸 ----------
export function pollFieldsHtml() {
  return `
    <details class="poll-attach">
      <summary>📊 설문 붙이기 (선택)</summary>
      <label>질문 <span class="muted sm">(비우면 글 제목을 써요)</span><input type="text" name="poll_title"></label>
      <fieldset><legend>선택지 (2개 이상)</legend>
        <div class="optBox">
          <label><span class="sr-only">선택지 1</span><input type="text" name="o" placeholder="선택지 1"></label>
          <label><span class="sr-only">선택지 2</span><input type="text" name="o" placeholder="선택지 2"></label>
        </div>
        <button type="button" class="btn sm addOpt">선택지 추가</button>
      </fieldset>
      <label class="check"><input type="checkbox" name="multiple"> 여러 개 선택 가능</label>
      <label class="check"><input type="checkbox" name="anonymous"> 익명 투표 (누가 어디에 투표했는지 숨김)</label>
      <label>마감 일시 (선택) <input type="datetime-local" name="closes_at"></label>
    </details>`;
}

export function bindPollFields(form) {
  const box = form.querySelector('.optBox');
  form.querySelector('.addOpt').onclick = () => {
    const n = box.querySelectorAll('[name=o]').length + 1;
    const l = document.createElement('label');
    l.innerHTML = `<span class="sr-only">선택지 ${n}</span><input type="text" name="o" placeholder="선택지 ${n}">`;
    box.append(l);
    l.querySelector('input').focus();
  };
}

// 입력값 확인: 선택지를 하나도 안 썼으면 null(설문 없음), 1개뿐이면 오류
export function readPollFields(form) {
  const labels = [...form.querySelectorAll('[name=o]')].map((i) => i.value.trim()).filter(Boolean);
  if (!labels.length) return null;
  if (labels.length < 2) throw new Error('설문 선택지를 2개 이상 입력해 주세요.');
  return {
    title: form.poll_title.value.trim() || form.title.value.trim(),
    multiple: form.multiple.checked,
    anonymous: form.anonymous.checked,
    closes_at: form.closes_at.value ? new Date(form.closes_at.value).toISOString() : null,
    labels,
  };
}

export async function createPoll(issueId, p) {
  const { data, error } = await sb.from('polls').insert({
    issue_id: issueId, title: p.title, multiple: p.multiple, anonymous: p.anonymous, closes_at: p.closes_at,
  }).select('id');
  if (error) throw new Error(error.message);
  const pid = data[0].id;
  const { error: e2 } = await sb.from('poll_options').insert(p.labels.map((label, i) => ({ poll_id: pid, label, sort: i })));
  if (e2) { await sb.from('polls').delete().eq('id', pid); throw new Error(e2.message); }
}

// ---------- 논의 글 안의 설문 상자 ----------
export async function renderPollBox(box, issueId) {
  const { data: p } = await sb.from('polls').select('*').eq('issue_id', issueId).maybeSingle();
  if (!p) { box.hidden = true; return; }
  box.hidden = false;
  const [{ data: opts }, { data: res }, { data: total }] = await Promise.all([
    sb.from('poll_options').select('*').eq('poll_id', p.id).order('sort'),
    sb.rpc('poll_results', { p_poll: p.id }),
    sb.rpc('poll_voter_count', { p_poll: p.id }),
  ]);
  const r = Object.fromEntries((res || []).map((x) => [x.option_id, x]));
  const voted = (res || []).some((x) => x.mine);
  const open = isOpen(p);
  const max = Math.max(1, ...(res || []).map((x) => x.votes));
  const type = p.multiple ? 'checkbox' : 'radio';

  box.innerHTML = `
    <h3>📊 ${esc(p.title)} <span class="badge">${open ? '진행 중' : '마감'}</span></h3>
    <p class="muted sm">${p.multiple ? '복수 선택' : '단일 선택'} · ${p.anonymous ? '익명' : '실명'} · 참여 ${total || 0}명
      ${p.closes_at ? ' · 마감 ' + esc(fmtDateTime(p.closes_at)) : ''}</p>
    <form class="voteForm">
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
      <div class="actions">
        ${canManage(p) ? (open
          ? '<button type="button" class="btn" data-close>지금 마감</button>'
          : '<button type="button" class="btn" data-reopen>다시 열기</button>') : ''}
        ${open ? `<button type="submit" class="btn primary">${voted ? '다시 투표' : '투표하기'}</button>` : ''}
      </div>
    </form>`;

  box.querySelector('.voteForm').onsubmit = async (e) => {
    e.preventDefault();
    const sel = [...e.target.querySelectorAll('[name=opt]:checked')].map((i) => i.value);
    if (!sel.length) return toast('선택지를 골라 주세요', true);
    const { error } = await sb.rpc('cast_vote', { p_poll: p.id, p_options: sel });
    if (error) return toast(error.message, true);
    toast('투표했어요');
    renderPollBox(box, issueId);
  };
  const toggle = async (closed) => {
    if (closed && !confirmBox('설문을 지금 마감할까요?')) return;
    const { error } = await sb.from('polls').update({ closed }).eq('id', p.id);
    if (error) return toast(error.message, true);
    renderPollBox(box, issueId);
  };
  box.querySelector('[data-close]')?.addEventListener('click', () => toggle(true));
  box.querySelector('[data-reopen]')?.addEventListener('click', () => toggle(false));
}
