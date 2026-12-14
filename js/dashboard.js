import { sb, state, esc, nextOccurrence, today, fmtMD, dday, fmtDate, photoUrl } from './core.js';
import { openDetail } from './family.js';
import { kinTable } from './kinship.js';

let myKin = new Map();

const CAT = { notice: '공지', event: '행사', happy: '경사', sad: '조사' };
export const catLabel = (c) => CAT[c] || c;

/** 생일·기일 목록 (days 일 이내) */
export function anniversaries(days = 60) {
  const t = today();
  const limit = new Date(t); limit.setDate(limit.getDate() + days);
  const out = [];
  for (const p of state.persons) {
    if (!p.is_deceased && p.birth_md) {
      const d = nextOccurrence(p.birth_md, p.birth_lunar);
      if (d && d <= limit) out.push({ type: 'birth', p, d, n: p.birth_year ? d.getFullYear() - p.birth_year : null });
    }
    if (p.is_deceased && p.death_md) {
      const d = nextOccurrence(p.death_md, p.death_lunar);
      if (d && d <= limit) out.push({ type: 'memorial', p, d, n: p.death_year ? d.getFullYear() - p.death_year : null });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

function annItem(a) {
  const img = photoUrl(a.p);
  const lunar = a.type === 'birth' ? a.p.birth_lunar : a.p.death_lunar;
  const md = a.type === 'birth' ? a.p.birth_md : a.p.death_md;
  const sub = a.type === 'birth'
    ? (a.n != null ? `만 ${a.n}세 생일` : '생일')
    : (a.n != null && a.n > 0 ? `${a.n}주기` : '기일');
  const lunarNote = lunar ? ` · 음력 ${Number(md.slice(0, 2))}.${Number(md.slice(3))}` : '';
  const k = myKin.get(a.p.id);
  const rel = k && k.side !== 'self' ? `${k.term} · ` : '';
  return `<li>
    <button type="button" class="ann ${a.type}" data-pid="${esc(a.p.id)}">
      ${img ? `<img src="${esc(img)}" alt="">` : `<span class="avatar" aria-hidden="true">${esc(a.p.name.slice(0, 1))}</span>`}
      <span class="ann-main"><strong>${esc(a.p.name)}</strong> <span class="muted">${esc(rel + sub)}</span>
        <span class="ann-date">${esc(fmtMD(a.d))}${esc(lunarNote)}</span></span>
      <span class="dday ${dday(a.d) === 'D-DAY' ? 'now' : ''}">${dday(a.d)}</span>
    </button></li>`;
}

export async function renderDashboard(view) {
  const me = state.profile?.person_id;
  myKin = me && state.byId.has(me) ? kinTable(state.persons, me) : new Map();
  const anns = anniversaries(60);
  const births = anns.filter((a) => a.type === 'birth');
  const mems = anns.filter((a) => a.type === 'memorial');
  const alive = state.persons.filter((p) => !p.is_deceased).length;

  view.innerHTML = `
    <div class="page-head"><h2>대시보드</h2></div>
    <section class="stats" aria-label="가족 현황">
      <div class="stat"><span class="num">${state.persons.length}</span><span class="lbl">전체 구성원</span></div>
      <div class="stat"><span class="num">${alive}</span><span class="lbl">생존</span></div>
      <div class="stat"><span class="num">${state.persons.length - alive}</span><span class="lbl">작고</span></div>
      <div class="stat"><span class="num" id="statOpen">–</span><span class="lbl">진행 중 설문·논의</span></div>
    </section>

    <div class="grid">
      <section class="panel" aria-labelledby="hBirth">
        <h3 id="hBirth">다가오는 생일 <span class="muted">60일 이내</span></h3>
        ${births.length ? `<ul class="ann-list">${births.map(annItem).join('')}</ul>` : '<p class="muted">예정된 생일이 없어요.</p>'}
      </section>
      <section class="panel" aria-labelledby="hMem">
        <h3 id="hMem">다가오는 기일·추모 <span class="muted">60일 이내</span></h3>
        ${mems.length ? `<ul class="ann-list">${mems.map(annItem).join('')}</ul>` : '<p class="muted">예정된 기일이 없어요.</p>'}
      </section>
      <section class="panel" aria-labelledby="hNotice">
        <h3 id="hNotice">공지·경조사 <a class="more" href="#/notices">전체 보기</a></h3>
        <ul class="simple-list" id="dashNotices"><li class="muted">불러오는 중…</li></ul>
      </section>
      <section class="panel" aria-labelledby="hTalk">
        <h3 id="hTalk">진행 중인 설문·논의</h3>
        <ul class="simple-list" id="dashOpen"><li class="muted">불러오는 중…</li></ul>
      </section>
    </div>
    <p class="meta">음력 날짜는 올해 양력으로 바꿔서 보여줘요. 비공개로 설정된 생일·기일은 표시되지 않아요.</p>`;

  view.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = () => openDetail(b.dataset.pid)));

  const [notices, polls, issues, myVotes] = await Promise.all([
    sb.from('notices').select('id,category,title,event_date,pinned,created_at').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(5),
    sb.from('polls').select('id,title,closes_at,closed').eq('closed', false).order('created_at', { ascending: false }).limit(10),
    sb.from('issues').select('id,title,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(5),
    sb.from('poll_votes').select('poll_id'),
  ]);

  const nl = notices.data || [];
  view.querySelector('#dashNotices').innerHTML = nl.length
    ? nl.map((n) => `<li><a href="#/notices/${esc(n.id)}"><span class="badge c-${esc(n.category)}">${esc(catLabel(n.category))}</span> ${n.pinned ? '<span class="sr-only">고정</span>' : ''}${esc(n.title)}</a>
        <span class="muted">${n.event_date ? esc(fmtDate(n.event_date)) : esc(fmtDate(n.created_at))}</span></li>`).join('')
    : '<li class="muted">등록된 공지가 없어요.</li>';

  const voted = new Set((myVotes.data || []).map((v) => v.poll_id));
  const now = new Date();
  const openPolls = (polls.data || []).filter((p) => !p.closes_at || new Date(p.closes_at) > now);
  const il = issues.data || [];
  view.querySelector('#statOpen').textContent = openPolls.length + il.length;
  const items = [
    ...openPolls.map((p) => `<li><a href="#/polls/${esc(p.id)}"><span class="badge">설문</span> ${esc(p.title)}</a>
      <span class="muted">${voted.has(p.id) ? '참여함' : '<strong>미참여</strong>'}${p.closes_at ? ' · ~' + esc(fmtDate(p.closes_at)) : ''}</span></li>`),
    ...il.map((i) => `<li><a href="#/issues/${esc(i.id)}"><span class="badge">논의</span> ${esc(i.title)}</a>
      <span class="muted">${esc(fmtDate(i.created_at))}</span></li>`),
  ];
  view.querySelector('#dashOpen').innerHTML = items.length ? items.join('') : '<li class="muted">진행 중인 항목이 없어요.</li>';
}
