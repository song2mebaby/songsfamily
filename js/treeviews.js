// 가계도 추가 보기: 방사형(나 중심 호칭 렌즈), 축약형(열둘 갈래)
import { state, esc, photoUrl, genBadge } from './core.js';
import { sortPersons } from './tree.js';

const genOf = (p) => p.generation ?? state.byId.get(p.spouse_id)?.generation ?? null;
const avatar = (p, cls = '') => {
  const img = photoUrl(p);
  return img ? `<img class="tv-ph ${cls}" src="${esc(img)}" alt="">` : `<span class="tv-ph tv-av ${cls}" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`;
};

// ---------------- 방사형: 나 중심 호칭 렌즈 ----------------
const RINGS = [
  { key: 1, label: '1~2촌', test: (c) => c != null && c <= 2 },
  { key: 2, label: '3~4촌', test: (c) => c != null && c >= 3 && c <= 4 },
  { key: 3, label: '5촌 이상 · 인척', test: (c) => c == null || c >= 5 },
];
const SIDES = [['all', '전체'], ['친가', '친가'], ['외가', '외가'], ['in', '배우자 쪽']];
let lensSide = 'all';

export function drawLens(box, refId, kinOf) {
  const ref = state.byId.get(refId);
  if (!ref) { box.innerHTML = '<p class="empty">위에서 호칭 기준 인물을 골라 주세요.</p>'; return ''; }
  const sideOk = (k) => lensSide === 'all' || (lensSide === 'in' ? ['시가', '처가', '배우자 쪽'].includes(k.side) : k.side === lensSide);
  const people = state.persons
    .map((p) => ({ p, k: kinOf(p.id) }))
    .filter(({ p, k }) => k && k.side !== 'self' && p.id !== refId && sideOk(k));
  const SIDE_ORDER = { 친가: 0, 외가: 1, 시가: 2, 처가: 2, '배우자 쪽': 2 };
  people.sort((a, b) => (SIDE_ORDER[a.k.side] ?? 9) - (SIDE_ORDER[b.k.side] ?? 9) || (a.k.chon ?? 99) - (b.k.chon ?? 99) || sortPersons(a.p, b.p));
  const rings = RINGS.map((r) => ({ ...r, list: people.filter(({ k }) => r.test(k.chon)) }));

  const node = ({ p, k }, ring) => `<button type="button" class="lens-node r${ring} ${p.is_deceased ? 'dead' : ''}" data-pid="${esc(p.id)}"
      aria-label="${esc(`${k.term}, ${p.name}${k.chon != null ? `, ${k.chon}촌` : ''}${p.is_deceased ? ', 작고' : ''}, 상세 보기`)}">
      <span class="ln-term">${esc(k.term)}</span>
      <span class="ln-name">${esc(p.name)}${k.chon != null ? ` · ${k.chon}촌` : ''}</span>
    </button>`;

  const chips = `<div class="filters lens-filters" role="group" aria-label="보여 줄 쪽">${SIDES.map(([v, l]) =>
    `<button type="button" class="chip" data-side="${v}" aria-pressed="${lensSide === v}">${l}</button>`).join('')}</div>`;

  box.innerHTML = `${chips}
    <div class="lens" id="lensStage">
      <div class="lens-me">${avatar(ref, 'lg')}<strong>${esc(ref.name)}</strong><span>기준</span></div>
      ${rings.map((r) => `<section class="lens-ring ring${r.key}" aria-label="${r.label} ${r.list.length}명">
        <h4>${r.label} <span>${r.list.length}명</span></h4>
        <div class="lens-nodes">${r.list.map((x) => node(x, r.key)).join('') || '<p class="muted">없어요.</p>'}</div>
      </section>`).join('')}
    </div>`;
  box.querySelectorAll('[data-side]').forEach((b) => (b.onclick = () => { lensSide = b.dataset.side; drawLens(box, refId, kinOf); }));
  layoutLens(box.querySelector('#lensStage'));
  return `${ref.name} 기준 · 가까운 촌수일수록 가운데에 크게 보여요. 이름을 누르면 상세 정보가 열려요.`;
}

// PC: 고리 모양으로 배치 / 휴대폰: 촌수 묶음 목록 (CSS가 처리, 여기서는 좌표만 계산)
function layoutLens(stage) {
  if (!stage) return;
  const wide = stage.clientWidth >= 720;
  stage.classList.toggle('radial', wide);
  stage.querySelectorAll('.lens-node').forEach((n) => { n.style.left = n.style.top = ''; });
  if (!wide) { stage.style.height = ''; return; }
  const counts = [...stage.querySelectorAll('.lens-ring')].map((r) => r.querySelectorAll('.lens-node').length);
  // 고리 반지름: 칸이 겹치지 않게 사람 수에 따라 늘림
  const minGap = [120, 112, 104];
  let rad = [150, 270, 390];
  counts.forEach((c, i) => {
    const need = (c * minGap[i]) / (2 * Math.PI);
    if (need > rad[i]) { const d = need - rad[i]; for (let j = i; j < 3; j++) rad[j] += d; }
  });
  // 가로는 화면 폭 안에 들어오게 줄이고(타원), 모자란 둘레는 세로로 늘림
  const W = stage.clientWidth, maxRx = W / 2 - 80;
  const rx = rad.map((r) => Math.min(r, maxRx * (r / rad[2])));
  const ry = rad.map((r, i) => (rx[i] < r ? r + (r - rx[i]) * 0.6 : r));
  const R = ry[2] + 60;
  stage.style.height = R * 2 + 'px';
  stage.style.setProperty('--cx', W / 2 + 'px');
  stage.style.setProperty('--cy', R + 'px');
  stage.querySelectorAll('.lens-ring').forEach((ring, i) => {
    ring.style.setProperty('--rx', rx[i] + 'px');
    ring.style.setProperty('--ry', ry[i] + 'px');
    const nodes = [...ring.querySelectorAll('.lens-node')];
    nodes.forEach((n, j) => {
      const a = -Math.PI / 2 + (2 * Math.PI * (j + 0.5)) / nodes.length;
      n.style.left = W / 2 + rx[i] * Math.cos(a) + 'px';
      n.style.top = R + ry[i] * Math.sin(a) + 'px';
    });
  });
}
addEventListener('resize', () => layoutLens(document.getElementById('lensStage')));

// ---------------- 축약형: 열둘 갈래 ----------------
// 25세 집마다 아들(26세)에 번호를 매겨 펼침. 딸은 번호 없이 같은 집 아래에.
export function drawTwelve(box) {
  const kids = (p) => state.persons.filter((c) => c.father_id === p.id || c.mother_id === p.id).sort(sortPersons);
  const houses = state.persons.filter((p) => p.generation === 25 && p.gender !== 'F').sort(sortPersons);
  if (!houses.length) { box.innerHTML = '<p class="empty">25세 구성원이 아직 없어요.</p>'; return ''; }
  const root = state.byId.get(houses[0].father_id);
  const rootSp = root && state.byId.get(root.spouse_id);
  const nameBtn = (p, cls = '') => `<button type="button" class="linkish tw-name ${cls}" data-pid="${esc(p.id)}">${esc(p.name)}</button>`;
  let no = 0, sons = 0, daughters = 0;

  const houseHtml = houses.map((h) => {
    const ch = kids(h);
    const s = ch.filter((c) => c.gender !== 'F');
    const d = ch.filter((c) => c.gender === 'F');
    sons += s.length; daughters += d.length;
    const sp = state.byId.get(h.spouse_id);
    return `<section class="tw-house">
      <header class="tw-house-head">${genBadge(25, 'static')}<span>${nameBtn(h)}${sp ? ` <span class="muted">· ${esc(sp.name)}</span>` : ''} 집</span><span class="muted tw-cnt">아들 ${s.length} · 딸 ${d.length}</span></header>
      <ol class="tw-sons">${s.map((son) => {
        no += 1;
        const sp2 = state.byId.get(son.spouse_id);
        const gk = kids(son);
        return `<li class="tw-son">
          <span class="tw-no" aria-hidden="true">${no}</span>
          ${avatar(son)}
          <div class="tw-son-main"><span class="sr-only">${no}번째 갈래, </span>${nameBtn(son, 'strong')}
            ${sp2 ? `<span class="muted tw-sp">${esc(sp2.name)}</span>` : ''}
            <span class="tw-kidcount">자녀 ${gk.length}</span>
            ${gk.length ? `<span class="tw-kids">${gk.map((g) => nameBtn(g, 'sm')).join('')}</span>` : ''}
          </div></li>`;
      }).join('') || '<li class="muted tw-empty">등록된 아들이 없어요.</li>'}</ol>
      ${d.length ? `<p class="tw-daughters"><span class="tw-dl">딸</span>${d.map((x) => nameBtn(x, 'sm')).join('')}</p>` : ''}
    </section>`;
  }).join('');

  box.innerHTML = `
    <div class="tw">
      ${root ? `<div class="tw-root">${genBadge(24, 'static')} ${nameBtn(root, 'strong')}${rootSp ? ` <span class="muted">· ${esc(rootSp.name)}</span>` : ''}</div>` : ''}
      <p class="tw-title"><strong>열둘 갈래</strong> 25세 ${houses.length}형제의 아들 <b>${sons}명</b>${daughters ? ` · 딸 ${daughters}명` : ''}</p>
      <div class="tw-houses">${houseHtml}</div>
    </div>`;
  return `25세 집마다 아들(26세)에 번호를 매겨 펼쳤어요. 딸은 같은 집 아래에 따로 보여요. 이름을 누르면 상세 정보가 열려요.`;
}
