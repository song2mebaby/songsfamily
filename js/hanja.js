// 한자식 호칭: ① 우리 가족 한자 명칭(기준 인물 기준) ② 촌수와 한자 명칭(참고표)
import { state, esc, loadPersons } from './core.js';
import { KIN_ALT, TOKEN_WORD } from './kinship-data.js';
import { shortDesc } from './kinship.js';
import { computeKin, kinOf, getRef, setRef, refOptions } from './family.js';

const WORD = { ...TOKEN_WORD, eB: '손위 남자 형제', eZ: '손위 여자 형제', yB: '손아래 남자 형제', yZ: '손아래 여자 형제', B: '남자 형제', Z: '여자 형제', c: '자녀' };
const GROUPS = ['친가', '외가', '자손·사돈', '처가', '시가'];

// KIN_ALT 키 → 참고표 한 줄
function refRows() {
  return Object.entries(KIN_ALT).map(([k, alt]) => {
    let who = '';
    if (/^[MF]\|/.test(k)) { who = k[0] === 'M' ? '남자 기준' : '여자 기준'; k = k.slice(2); }
    const t = k.split('.');
    const inlaw = t.some((x) => x === 'h' || x === 'w');
    const chon = inlaw ? null : t.reduce((n, x) => n + (/[BZ]$/.test(x) ? 2 : 1), 0);
    const g = t[0] === 'm' ? '외가' : t[0] === 'w' ? '처가' : t[0] === 'h' ? '시가' : 'sdc'.includes(t[0]) ? '자손·사돈' : '친가';
    return { g, chon, desc: shortDesc(t, t.map((x) => WORD[x] || x)).join('의 '), who, alt };
  }).sort((a, b) => GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g) || (a.chon ?? 99) - (b.chon ?? 99));
}

export async function renderHanja(view) {
  if (!state.persons.length) await loadPersons();
  const refId = computeKin();
  const ref = state.byId.get(refId);
  const mine = state.persons
    .map((p) => ({ p, k: kinOf(p.id) }))
    .filter(({ k }) => k?.alt && k.side !== 'self')
    .sort((a, b) => (a.k.chon ?? 99) - (b.k.chon ?? 99));
  const rows = refRows();

  view.innerHTML = `
    <div class="page-head"><h2>한자식 호칭</h2></div>
    <p class="lead">족보·제사·경조사에서 쓰는 촌수 한자 명칭이에요. 평소에는 가계도 호칭표의 쉬운 호칭을 쓰면 돼요.</p>
    <nav class="origin-toc" aria-label="이 페이지 목차">
      <a href="#h-mine-s">우리 가족 한자 명칭</a><a href="#h-ref-s">촌수와 한자 명칭</a>
    </nav>

    <section class="panel origin" id="h-mine-s" aria-labelledby="h-mine">
      <h3 id="h-mine">우리 가족 한자 명칭</h3>
      <label class="inline">기준 인물 <select id="hjRef">${refOptions(refId)}</select></label>
      ${!ref ? '<p class="empty">기준 인물을 골라 주세요.</p>' : !mine.length ? '<p class="empty">한자 명칭이 있는 가족이 아직 없어요.</p>' : `
      <div class="table-wrap"><table class="kin-table">
        <caption class="sr-only">${esc(ref.name)} 기준 가족의 호칭: 이름, 호칭, 촌수, 부를 때, 한자 명칭, 관계</caption>
        <thead><tr><th scope="col">이름</th><th scope="col">호칭</th><th scope="col">촌수</th><th scope="col">부를 때</th><th scope="col">한자 명칭</th><th scope="col">관계</th></tr></thead>
        <tbody>${mine.map(({ p, k }) => `<tr>
          <th scope="row">${esc(p.name)}</th>
          <td>${esc(k.term)}</td><td class="nowrap">${k.chon != null ? `${k.chon}촌` : '인척'}</td>
          <td>${esc(k.call || k.term)}</td><td><strong>${esc(k.alt)}</strong></td><td class="muted">${esc(k.desc)}</td></tr>`).join('')}</tbody>
      </table></div>`}
    </section>

    <section class="panel origin" id="h-ref-s" aria-labelledby="h-ref">
      <h3 id="h-ref">촌수와 한자 명칭</h3>
      <p class="muted small">가계도에 아직 없는 관계도 찾아볼 수 있어요. 교육부 「1촌부터 8촌까지」 촌수표와 국립국어원 「표준 언어 예절」을 참고했어요.</p>
      ${GROUPS.map((g) => {
        const list = rows.filter((r) => r.g === g);
        return list.length ? `<h4>${g}</h4>
        <div class="table-wrap"><table class="kin-table">
          <caption class="sr-only">${g} 촌수와 한자 명칭: 관계, 촌수, 한자 명칭</caption>
          <thead><tr><th scope="col">관계</th><th scope="col">촌수</th><th scope="col">한자 명칭</th></tr></thead>
          <tbody>${list.map((r) => `<tr><th scope="row">나의 ${esc(r.desc)}${r.who ? ` <span class="muted small">(${r.who})</span>` : ''}</th>
            <td class="nowrap">${r.chon != null ? `${r.chon}촌` : '인척'}</td><td><strong>${esc(r.alt)}</strong></td></tr>`).join('')}</tbody>
        </table></div>` : '';
      }).join('')}
    </section>`;

  view.querySelector('#hjRef').onchange = (e) => { setRef(e.target.value || null); renderHanja(view); };
  view.querySelector('.origin-toc').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#h-"]');
    if (!a) return;
    e.preventDefault();
    view.querySelector(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
