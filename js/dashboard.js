import { sb, state, esc, nextOccurrence, today, fmtMD, dday, fmtDate, photoUrl, loadPersons, ageMilestone, weddingMilestone } from './core.js';
import { openDetail } from './family.js';
import { kinTable } from './kinship.js';
import { buildForest } from './tree.js';
import { missingFields } from './me.js';

let myKin = new Map();

const CAT = { notice: '공지', free: '자유', event: '행사', happy: '경사', sad: '조사', issue: '논의' };
export const catLabel = (c) => CAT[c] || c;

// 월일까지 공개한 경우만 대시보드에 노출 (관리자·직계에게도 동일하게 적용)
// vis 가 없으면(직계가 아닌 사람) 서버가 이미 비공개 월일을 가려서 보냄
const mdPublic = (p, k) => {
  if (!p.vis) return true;
  const l = p.vis[k] || (p.vis[`${k}_md`] === false ? 'year' : 'full');
  return l === 'full';
};

/** 뱃지 색: 은혼식 은색, 진주혼식 진주색, 금혼식 금색, 회혼례 홍색, 큰 생신은 기본(분홍) */
export const badgeTone = (name) => ({ 은혼식: 'b-silver', 진주혼식: 'b-pearl', 금혼식: 'b-gold', 회혼례: 'b-red' }[name] || '');

/** 환갑·칠순…, 은혼식·금혼식… 이름 */
const bigName = (a) => a.n == null ? null : a.type === 'birth' ? ageMilestone(a.n) : a.type === 'wedding' ? weddingMilestone(a.n) : null;

/** 생일·기일 목록 (days 일 이내) */
export function anniversaries(days = 60) {
  const t = today();
  const limit = new Date(t); limit.setDate(limit.getDate() + days);
  const out = [];
  for (const p of state.persons) {
    if (!p.is_deceased && p.birth_md && mdPublic(p, 'birth')) {
      const d = nextOccurrence(p.birth_md, p.birth_lunar);
      if (d && d <= limit) out.push({ type: 'birth', p, d, n: p.birth_year ? d.getFullYear() - p.birth_year : null });
    }
    // 결혼기념일: 부부 중 한 번만, 둘 다 생존한 경우
    if (p.marriage_md && mdPublic(p, 'marriage') && !p.is_deceased) {
      const sp = state.byId.get(p.spouse_id);
      const first = !sp || p.id < sp.id;
      if (first && !sp?.is_deceased) {
        const d = nextOccurrence(p.marriage_md, false);
        if (d && d <= limit) out.push({ type: 'wedding', p, sp, d, n: p.marriage_year ? d.getFullYear() - p.marriage_year : null });
      }
    }
    if (p.is_deceased && p.death_md && mdPublic(p, 'death')) {
      const d = nextOccurrence(p.death_md, p.death_lunar);
      if (d && d <= limit) out.push({ type: 'memorial', p, d, n: p.death_year ? d.getFullYear() - p.death_year : null });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

function annItem(a) {
  const img = photoUrl(a.p);
  const lunar = a.type === 'birth' ? a.p.birth_lunar : a.type === 'memorial' ? a.p.death_lunar : false;
  const md = a.type === 'birth' ? a.p.birth_md : a.type === 'memorial' ? a.p.death_md : a.p.marriage_md;
  const sub = a.type === 'birth'
    ? (a.n != null ? `만 ${a.n}세 생일` : '생일')
    : a.type === 'wedding'
      ? (a.n != null && a.n > 0 ? `결혼 ${a.n}주년` : '결혼기념일')
      : (a.n != null && a.n > 0 ? `${a.n}주기` : '기일');
  const big = bigName(a);
  const lunarNote = lunar ? ` · 음력 ${Number(md.slice(0, 2))}.${Number(md.slice(3))}` : '';
  const term = (x) => { const k = x && myKin.get(x.id); return k ? (k.side === 'self' ? '나' : k.term) : ''; };
  const rel = [term(a.p), a.sp ? term(a.sp) : ''].filter(Boolean).join('·');
  const relText = rel && rel !== '나' ? `${rel} · ` : '';
  return `<li>
    <button type="button" class="ann ${a.type}" data-pid="${esc(a.p.id)}">
      ${img ? `<img src="${esc(img)}" alt="">` : `<span class="avatar" aria-hidden="true">${esc(a.p.name.slice(0, 1))}</span>`}
      <span class="ann-main"><strong>${esc(a.p.name)}${a.sp ? ' · ' + esc(a.sp.name) : ''}</strong> <span class="muted">${esc(relText + sub)}</span>${big ? ` <span class="badge big ${badgeTone(big)}">${esc(big)}</span>` : ''}
        <span class="ann-date">${esc(fmtMD(a.d))}${esc(lunarNote)}</span></span>
      <span class="dday ${dday(a.d) === 'D-DAY' ? 'now' : ''}">${dday(a.d)}</span>
    </button></li>`;
}

export async function renderDashboard(view) {
  const me = state.profile?.person_id;
  myKin = me && state.byId.has(me) ? kinTable(state.persons, me) : new Map();
  const anns = anniversaries(60);
  const births = anns.filter((a) => a.type === 'birth' || a.type === 'wedding');
  const mems = anns.filter((a) => a.type === 'memorial');
  const alive = state.persons.filter((p) => !p.is_deceased).length;
  const t = today();
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const monthEnd = new Date(t.getFullYear(), t.getMonth() + 1, 0);
  const thisMonth = (a) => a.d <= monthEnd;
  const name = state.profile?.display_name || '';

  // 다음 기념일 (히어로)
  const next = anns[0];
  const nk = next && myKin.get(next.p.id);
  const heroTitle = next
    ? (next.type === 'wedding'
      ? `${next.p.name} · ${next.sp?.name || ''} ${bigName(next) || (next.n ? `결혼 ${next.n}주년` : '결혼기념일')} · ${dday(next.d)}`
      : `${nk && nk.side !== 'self' ? nk.term + ' ' : ''}${next.p.name} ${next.type === 'birth' ? (bigName(next) || '생신') : '기일'} · ${dday(next.d)}`)
    : '가족 기념일을 확인하세요.';
  const heroSub = next ? fmtMD(next.d) : '구성원의 생일·기일을 등록하면 여기에 가장 가까운 날이 보여요.';

  // 세대별 구성원
  const gens = [];
  const walk = (n, d) => {
    gens[d] = (gens[d] || 0) + 1 + (n.spouse ? 1 : 0);
    n.children.forEach((c) => walk(c, d + 1));
  };
  buildForest(state.persons, state.secondWives).forEach((n) => walk(n, 0));
  const gmax = Math.max(1, ...gens.filter(Boolean));

  view.innerHTML = `
    <p class="today">${t.getFullYear()}년 ${t.getMonth() + 1}월 ${t.getDate()}일 ${WEEK[t.getDay()]}요일</p>
    <h2 class="hello"><em>${esc(name)}</em>님 안녕하세요.</h2>
    ${(() => {
      const mine = state.byId.get(state.profile?.person_id);
      if (!mine) return `<a class="todo-banner" href="#/me"><strong>가계도에서 나를 연결해 주세요.</strong> 연결하면 내 정보와 가족 정보를 직접 채울 수 있어요. <span>나 찾기 →</span></a>`;
      const miss = missingFields(mine);
      return miss.length ? `<a class="todo-banner" href="#/me"><strong>내 정보 ${miss.length}개를 더 채워 주세요.</strong> ${esc(miss.join(', '))} <span>채우기 →</span></a>` : '';
    })()}
    <button type="button" class="hero" ${next ? `data-pid="${esc(next.p.id)}"` : 'data-go="#/family"'}>
      <span class="hero-tag">다가오는 가족 기념일</span>
      <strong>${esc(heroTitle)}</strong>
      <span class="hero-sub">${esc(heroSub)}</span>
      <span class="hero-btn">바로가기 →</span>
    </button>

    <div class="sec-head"><h3>대시보드 · 가족 현황</h3>
      <span class="sec-actions">
        <a class="btn band-btn" href="https://www.band.us/band/50306494/post" target="_blank" rel="noopener">송가네 밴드 가기<span class="sr-only"> (네이버 밴드, 새 창)</span></a>
        <button type="button" class="btn" id="dashRefresh">새로고침</button>
      </span></div>
    <section class="stats" aria-label="가족 현황">
      <div class="stat"><span class="num">${state.persons.length}명</span><span class="lbl">전체 구성원</span></div>
      <div class="stat"><span class="num">${alive}명</span><span class="lbl">생존</span></div>
      <div class="stat"><span class="num">${state.persons.length - alive}명</span><span class="lbl">작고</span></div>
      <div class="stat"><span class="num">${births.filter((a) => a.type === 'birth' && thisMonth(a)).length}건</span><span class="lbl">이번 달 생일</span></div>
      <div class="stat"><span class="num">${mems.filter(thisMonth).length}건</span><span class="lbl">이번 달 기일</span></div>
      <div class="stat" id="statVote"><span class="num" id="statOpen">–</span><span class="lbl">미참여 설문</span></div>
    </section>

    <div class="grid">
      <section class="panel" aria-labelledby="hBirth">
        <h3 id="hBirth">다가오는 생일·결혼기념일 <span class="muted">60일 이내</span></h3>
        ${births.length ? `<ul class="ann-list">${births.map(annItem).join('')}</ul>` : '<p class="muted">예정된 생일·결혼기념일이 없어요.</p>'}
      </section>
      <section class="panel" aria-labelledby="hMem">
        <h3 id="hMem">다가오는 기일·추모 <span class="muted">60일 이내</span></h3>
        ${mems.length ? `<ul class="ann-list">${mems.map(annItem).join('')}</ul>` : '<p class="muted">예정된 기일이 없어요.</p>'}
      </section>
      <section class="panel" aria-labelledby="hGen">
        <h3 id="hGen">세대별 구성원</h3>
        ${gens.length ? `<ul class="bars">${gens.map((n, i) => `<li><span>${i + 1}세대</span>
          <span class="track" aria-hidden="true"><span style="width:${((n || 0) / gmax) * 100}%"></span></span>
          <span class="v">${n || 0}</span></li>`).join('')}</ul>` : '<p class="muted">구성원을 등록해 주세요.</p>'}
      </section>
      <section class="panel" aria-labelledby="hNotice">
        <h3 id="hNotice">게시판 최근 글 <a class="more" href="#/board">전체 보기</a></h3>
        <ul class="simple-list" id="dashNotices"><li class="muted">불러오는 중…</li></ul>
      </section>
      <section class="panel" aria-labelledby="hTalk">
        <h3 id="hTalk">진행 중인 논의·설문</h3>
        <ul class="simple-list" id="dashOpen"><li class="muted">불러오는 중…</li></ul>
      </section>
    </div>
    <p class="meta">음력 날짜는 올해 양력으로 바꿔서 보여줘요. 월일까지 공개한 생일·기일·결혼기념일만 표시돼요.</p>`;

  view.querySelector('[data-go]')?.addEventListener('click', () => (location.hash = '#/family'));
  view.querySelector('#dashRefresh').onclick = async () => {
    await loadPersons();
    renderDashboard(view);
  };
  view.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = () => openDetail(b.dataset.pid)));

  const [notices, polls, issues, myVotes] = await Promise.all([
    sb.from('notices').select('id,category,title,event_date,pinned,created_at').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(5),
    sb.from('polls').select('id,issue_id,title,closes_at,closed').eq('closed', false).order('created_at', { ascending: false }).limit(10),
    sb.from('issues').select('id,title,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(5),
    sb.from('poll_votes').select('poll_id'),
  ]);

  const nl = notices.data || [];
  view.querySelector('#dashNotices').innerHTML = nl.length
    ? nl.map((n) => `<li><a href="#/notices/${esc(n.id)}"><span class="badge c-${esc(n.category)}">${esc(catLabel(n.category))}</span> ${n.pinned ? '<span class="sr-only">고정</span>' : ''}${esc(n.title)}</a>
        <span class="muted">${n.event_date ? esc(fmtDate(n.event_date)) : esc(fmtDate(n.created_at))}</span></li>`).join('')
    : '<li class="muted">등록된 글이 없어요.</li>';

  const voted = new Set((myVotes.data || []).map((v) => v.poll_id));
  const now = new Date();
  const openPolls = (polls.data || []).filter((p) => !p.closes_at || new Date(p.closes_at) > now);
  const pollIssues = new Set(openPolls.map((p) => p.issue_id));
  const il = (issues.data || []).filter((i) => !pollIssues.has(i.id));
  const unvoted = openPolls.filter((p) => !voted.has(p.id)).length;
  view.querySelector('#statOpen').textContent = `${unvoted}건`;
  view.querySelector('#statVote').classList.toggle('hl', unvoted > 0);
  const items = [
    ...openPolls.map((p) => `<li><a href="#/issues/${esc(p.issue_id)}"><span class="badge">설문</span> ${esc(p.title)}</a>
      <span class="muted">${voted.has(p.id) ? '참여함' : '<strong>미참여</strong>'}${p.closes_at ? ' · ~' + esc(fmtDate(p.closes_at)) : ''}</span></li>`),
    ...il.map((i) => `<li><a href="#/issues/${esc(i.id)}"><span class="badge">논의</span> ${esc(i.title)}</a>
      <span class="muted">${esc(fmtDate(i.created_at))}</span></li>`),
  ];
  view.querySelector('#dashOpen').innerHTML = items.length ? items.join('') : '<li class="muted">진행 중인 항목이 없어요.</li>';
}
