import {
  sb, state, $, $$, esc, nl2br, isAdmin, toast, isLeader, parentKey, LEADER_ICON, openModal, closeModal, confirmBox, openLightbox,
  loadPersons, photoUrl, resizeImage, ageText, yearsText, fmtDateTime,
  solarDate, dayCount, nextMilestone, fmtMD, today, nextOccurrence,
  AGE_MILESTONES, WEDDING_MILESTONES, weddingMilestone, nextBigDay, birthTimeText, genBadge, logView,
} from './core.js';
import { buildForest, sortPersons } from './tree.js';
import { kinTable } from './kinship.js';
import { mountGallery, loadExtraPhotos, EXTRA_MAX } from './gallery.js';
import { drawTwelve } from './treeviews.js';
import { maskPhone, maskEmail, maskText, secretVal, secretInput } from './secret.js';

let zoom = 1;
const BIRTH_ORDER = ['첫째','둘째','셋째','넷째','다섯째','여섯째','일곱째','여덟째','아홉째','열째','열한째','열두째'];
let mode = 'twelve';    // 기본은 축약형 | tree(전체보기) | map(확장형) | twelve(축약형) | list(호칭표)
let zoomTo = null;      // 확대 비율을 바꾸는 함수 (renderFamily 안에서 정함)
const LOD = (z) => (z < 0.6 ? 'far' : z < 1.1 ? 'mid' : 'near');
let kin = new Map();    // personId → 호칭

// ---------------- 호칭 기준 인물 ----------------
export function getRef() {
  let r = null;
  try { r = localStorage.getItem('kinRef'); } catch { /* 저장소 사용 불가 */ }
  if (r && state.byId.has(r)) return r;
  const me = state.profile?.person_id;
  return me && state.byId.has(me) ? me : null;
}
export function setRef(id) {
  try { id ? localStorage.setItem('kinRef', id) : localStorage.removeItem('kinRef'); } catch { /* 무시 */ }
}
export function computeKin() {
  const r = getRef();
  kin = r ? kinTable(state.persons, r) : new Map();
  return r;
}
export const kinOf = (id) => kin.get(id);

export function refOptions(refId) {
  const me = state.byId.get(state.profile?.person_id);
  const opt = (p, label) => `<option value="${esc(p.id)}" ${p.id === refId ? 'selected' : ''}>${esc(label ? `${label} · ${p.name}` : p.name)}${p.birth_year ? ` (${p.birth_year})` : ''}</option>`;
  let html = refId ? '' : '<option value="">— 기준 인물을 고르세요 —</option>';
  if (me) {
    const near = [[me, '나']];
    const f = state.byId.get(me.father_id), m = state.byId.get(me.mother_id), sp = state.byId.get(me.spouse_id);
    if (f) near.push([f, '아버지']);
    if (m) near.push([m, '어머니']);
    if (sp) near.push([sp, '배우자']);
    state.persons.filter((x) => x.father_id === me.id || x.mother_id === me.id).sort(sortPersons)
      .forEach((c) => near.push([c, c.gender === 'F' ? '딸' : '아들']));
    html += `<optgroup label="나와 가까운 가족">${near.map(([p, l]) => opt(p, l)).join('')}</optgroup>`;
  }
  html += `<optgroup label="전체 구성원">${[...state.persons].sort(sortPersons).map((p) => opt(p)).join('')}</optgroup>`;
  return html;
}

// ---------------- 가계도 화면 ----------------
export async function renderFamily(view) {
  view.innerHTML = `
    <div class="page-head">
      <h2>가계도</h2>
      <button type="button" class="btn primary" id="btnAddPerson">구성원 추가</button>
    </div>
    <div class="toolbar">
      <label class="refsel">호칭 기준
        <select id="refSelect"></select></label>
      <div class="seg seg-views" role="group" aria-label="보기 방식">
        <button type="button" data-mode="twelve" aria-pressed="${mode === 'twelve'}">축약형</button>
        <button type="button" data-mode="tree" aria-pressed="${mode === 'tree'}">전체보기</button>
        <button type="button" data-mode="map" aria-pressed="${mode === 'map'}">확장형</button>
        <button type="button" data-mode="list" aria-pressed="${mode === 'list'}">호칭표</button>
      </div>
    </div>
    <div class="toolbar">
      <label class="search"><span class="sr-only">이름 검색</span>
        <input type="search" id="searchInput" placeholder="이름 검색"></label>
      <div class="zoom" role="group" aria-label="확대·축소">
        <button type="button" class="btn" id="zoomOut" aria-label="축소">−</button>
        <button type="button" class="btn" id="zoomReset" aria-label="원래 크기">${Math.round(zoom * 100)}%</button>
        <button type="button" class="btn" id="zoomIn" aria-label="확대">+</button>
      </div>
    </div>
    <div class="meta-row">
      <button type="button" class="btn sm" id="btnTreeGuide" aria-haspopup="dialog">이용 안내</button>
      <p class="meta" id="treeMeta"></p>
    </div>
    <div class="tree-stage" id="treeStage">
      <div class="tree-wrap" id="treeWrap" tabindex="0" aria-label="가계도 영역. 끌어서 이동, 휠로 확대·축소, 방향키로 이동"><div class="tree" id="tree" style="--zoom:${zoom}"></div></div>
      <div class="tree-corner">
        <button type="button" class="tree-top" id="treeTop" aria-label="맨 위로">TOP</button>
        <div class="minimap${localStorage.getItem('miniFold') === '1' ? ' folded' : ''}" id="miniMap" title="미니맵: 누르거나 끌면 그 위치로 이동">
          <button type="button" class="mm-fold" id="miniFold" aria-label="미니맵 접기/펴기" aria-expanded="${localStorage.getItem('miniFold') === '1' ? 'false' : 'true'}"></button>
          <div class="mm-body" aria-hidden="true"><svg id="miniSvg"></svg><span class="mm-view" id="miniView"></span></div>
        </div>
      </div>
    </div>
    <div id="kinList" hidden></div>
    <div id="altView" class="alt-view" hidden></div>`;

  $('#refSelect').onchange = (e) => { setRef(e.target.value || null); drawTree(); };
  // 휴대폰: 가계도를 보다가 페이지 맨 위로 (가계도 안에서는 손가락이 가계도를 움직이므로)
  $('#treeTop').onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  view.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => {
    const prev = mode;
    mode = b.dataset.mode;
    view.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    drawTree();
    if (prev !== mode) logView(`family-${mode}`); // 어떤 보기를 많이 쓰는지 통계로 확인
    if (mode === 'map' && prev !== 'map') requestAnimationFrame(() => zoomTo?.(0.5)); // 확장형은 전체가 보이게 시작
    if (mode === 'tree' && prev === 'map') requestAnimationFrame(() => zoomTo?.(1));
  }));
  $('#altView').onclick = (e) => {
    const b = e.target.closest('[data-pid]');
    if (b) openDetail(b.dataset.pid);
  };
  $('#kinList').onclick = (e) => {
    const b = e.target.closest('[data-pid]');
    if (b) openDetail(b.dataset.pid);
  };

  // 가계도 영역을 화면에 꼭 맞춤: 창 세로 크기에서 위쪽 영역을 뺀 만큼 (세로 690px 모니터에서도 페이지가 길어지지 않게)
  const fitTree = () => {
    const w = $('#treeWrap');
    if (!w || !w.isConnected) return removeEventListener('resize', fitTree);
    const top = w.getBoundingClientRect().top + window.scrollY;
    // 휴대폰: 페이지를 내려 가계도를 보되, 위 메뉴줄(고정)과 아래 120px은 비워 둠.
    // 가계도 안에서는 손가락이 가계도를 움직이므로, 아래 빈 곳을 끌어 페이지를 다시 올릴 수 있게.
    const mobile = window.innerWidth <= 768;
    const navH = document.querySelector('.navbar')?.offsetHeight || 0;
    w.style.height = (mobile ? Math.max(360, window.innerHeight - navH - 120)
      : Math.max(320, window.innerHeight - top - 16)) + 'px';
  };
  removeEventListener('resize', window.__fitTree || (() => {}));
  window.__fitTree = fitTree;
  addEventListener('resize', fitTree);
  requestAnimationFrame(fitTree);

  $('#btnAddPerson').onclick = () => openEdit(null);
  $('#searchInput').oninput = applySearch;
  // 확대·축소: fx, fy(가계도 영역 안 좌표)를 기준점으로 그 자리가 그대로 보이게
  const setZoom = (z, fx, fy, fine) => {
    const w = $('#treeWrap');
    const old = zoom;
    const nz = Math.min(1.6, Math.max(0.3, fine ? Math.round(z * 100) / 100 : Math.round(z * 10) / 10));
    if (nz === old) return;
    if (fx == null) { fx = w.clientWidth / 2; fy = w.clientHeight / 2; }
    const cx = (w.scrollLeft + fx) / old, cy = (w.scrollTop + fy) / old;
    zoom = nz;
    $('#tree').style.setProperty('--zoom', zoom);
    $('#zoomReset').textContent = Math.round(zoom * 100) + '%';
    $('#tree').dataset.lod = LOD(zoom);
    w.scrollLeft = cx * zoom - fx;
    w.scrollTop = cy * zoom - fy;
    updateMiniMap(true);
  };
  zoomTo = (z) => setZoom(z);
  $('#zoomIn').onclick = () => setZoom(zoom + 0.1);
  $('#zoomOut').onclick = () => setZoom(zoom - 0.1);
  $('#zoomReset').onclick = () => setZoom(1);
  $('#tree').onclick = (e) => {
    if (dragMoved) { dragMoved = false; return; } // 끌어서 이동한 뒤의 클릭은 무시
    const b = e.target.closest('.person');
    if (b) openDetail(b.dataset.id);
  };
  $('#btnTreeGuide').onclick = openTreeGuide;
  setupPan($('#treeWrap'), setZoom, () => zoom);
  setupMiniMap();
  drawTree();
}

// ---------------- 끌어서 이동 · 키보드 ----------------
let dragMoved = false;
function setupPan(wrap, setZoom, getZoom) {
  let start = null;
  // 휠: 커서 위치 기준 확대·축소 (Shift+휠은 좌우 이동)
  wrap.addEventListener('wheel', (e) => {
    if (e.shiftKey) return;
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    setZoom(getZoom() * f, e.clientX - r.left, e.clientY - r.top, true);
  }, { passive: false });
  // 두 손가락: 벌리면 확대, 오므리면 축소 (한 손가락은 기본 스크롤)
  const touches = new Map();
  let pinch = null;
  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: getZoom() };
    }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const [a, b] = [...touches.values()];
      const r = wrap.getBoundingClientRect();
      setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, true);
    }
  });
  const lift = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
  wrap.addEventListener('pointerup', lift);
  wrap.addEventListener('pointercancel', lift);
  wrap.addEventListener('scroll', () => updateMiniMap(false), { passive: true });

  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return; // 터치는 브라우저 기본 스크롤
    start = { x: e.clientX, y: e.clientY, l: wrap.scrollLeft, t: wrap.scrollTop, id: e.pointerId };
    dragMoved = false;
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!dragMoved && Math.hypot(dx, dy) < 5) return;
    if (!dragMoved) { dragMoved = true; wrap.setPointerCapture(e.pointerId); wrap.classList.add('dragging'); }
    wrap.scrollLeft = start.l - dx;
    wrap.scrollTop = start.t - dy;
  });
  const end = () => { if (start) { start = null; wrap.classList.remove('dragging'); setTimeout(() => (dragMoved = false), 0); } };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);

  wrap.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.shiftKey ? 320 : 80;
    const go = (x, y) => { e.preventDefault(); wrap.scrollBy({ left: x, top: y, behavior: 'smooth' }); };
    switch (e.key) {
      case 'ArrowLeft': return go(-step, 0);
      case 'ArrowRight': return go(step, 0);
      case 'ArrowUp': return go(0, -step);
      case 'ArrowDown': return go(0, step);
      case '+': case '=': e.preventDefault(); return setZoom(getZoom() + 0.1);
      case '-': case '_': e.preventDefault(); return setZoom(getZoom() - 0.1);
      case '0': e.preventDefault(); return setZoom(1);
      case 'Home': {
        e.preventDefault();
        return wrap.scrollTo({ top: 0, left: (wrap.scrollWidth - wrap.clientWidth) / 2, behavior: 'smooth' });
      }
      case 'n': case 'N': case 'ㅜ': {
        const me = state.profile?.person_id && wrap.querySelector(`.person[data-id="${state.profile.person_id}"]`);
        if (me) { e.preventDefault(); me.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }); me.focus({ preventScroll: true }); }
        return;
      }
      case '/': e.preventDefault(); return $('#searchInput')?.focus();
    }
  });
}

// ---------------- 미니맵 ----------------
const mmSize = () => (window.innerWidth <= 768 ? [112, 80] : [168, 120]);
let mmScale = 1;
function updateMiniMap(rebuild) {
  const w = $('#treeWrap'), mm = $('#miniMap');
  if (!w || !mm || !w.isConnected) return;
  const sw = w.scrollWidth, sh = w.scrollHeight;
  const fits = sw <= w.clientWidth + 4 && sh <= w.clientHeight + 4;
  mm.hidden = fits; // 한 화면에 다 들어오면 숨김
  if (fits) return;
  const [MM_W, MM_MAXH] = mmSize();
  mmScale = Math.min(MM_W / sw, MM_MAXH / sh);
  const W = Math.round(sw * mmScale), H = Math.round(sh * mmScale);
  if (rebuild) {
    const svg = $('#miniSvg');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const wr = w.getBoundingClientRect();
    svg.innerHTML = [...w.querySelectorAll('.person')].map((b) => {
      const r = b.getBoundingClientRect();
      const x = (r.left - wr.left + w.scrollLeft) * mmScale, y = (r.top - wr.top + w.scrollTop) * mmScale;
      const cls = b.classList.contains('me') ? 'me' : b.classList.contains('hit') ? 'hit' : '';
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, r.width * mmScale).toFixed(1)}" height="${Math.max(2, r.height * mmScale).toFixed(1)}" rx="1" class="${cls}"/>`;
    }).join('');
    const body = mm.querySelector('.mm-body'); body.style.width = W + 'px'; body.style.height = H + 'px';
  }
  const v = $('#miniView');
  v.style.left = w.scrollLeft * mmScale + 'px';
  v.style.top = w.scrollTop * mmScale + 'px';
  v.style.width = Math.min(W, w.clientWidth * mmScale) + 'px';
  v.style.height = Math.min(H, w.clientHeight * mmScale) + 'px';
}
function setupMiniMap() {
  const mm = $('#miniMap');
  const fold = $('#miniFold');
  fold.onclick = (e) => {
    e.stopPropagation();
    const f = mm.classList.toggle('folded');
    fold.setAttribute('aria-expanded', String(!f));
    try { localStorage.setItem('miniFold', f ? '1' : '0'); } catch { /* 저장 안 돼도 됨 */ }
  };
  fold.addEventListener('pointerdown', (e) => e.stopPropagation());
  const area = mm.querySelector('.mm-body');
  const jump = (e) => {
    const w = $('#treeWrap'), r = area.getBoundingClientRect();
    w.scrollLeft = (e.clientX - r.left) / mmScale - w.clientWidth / 2;
    w.scrollTop = (e.clientY - r.top) / mmScale - w.clientHeight / 2;
  };
  let down = false;
  area.addEventListener('pointerdown', (e) => { down = true; area.setPointerCapture(e.pointerId); jump(e); });
  area.addEventListener('pointermove', (e) => { if (down) jump(e); });
  area.addEventListener('pointerup', () => (down = false));
  area.addEventListener('pointercancel', () => (down = false));
  addEventListener('resize', () => updateMiniMap(true));
}

// 이용 안내 팝업 (도움말 '가계도 이용 안내'와 같은 내용)
export const TREE_GUIDE_HTML = `
  <h3>보기 방식</h3>
  <ul class="dots">
    <li><strong>축약형</strong>: 23세·24세 윗대 아래로 25세 가족마다 자녀(아들·딸)를 번호 매겨 보여요. 번호는 '출생 순서'(첫째·둘째…)를 먼저 따르고, 출생 순서가 없는 자녀는 남은 번호를 생일순으로 받아요.</li>
    <li><strong>전체보기</strong>: 윗대부터 아래로 모두 펼쳐 보여요.</li>
    <li><strong>확장형</strong>: 지도처럼 봐요. 멀리서는 세대 색 점, 보통 크기에서는 이름, 가까이 확대하면 사진·호칭·촌수·다가오는 생일까지 보여요.</li>
    <li><strong>호칭표</strong>: 기준 인물에서 본 호칭·촌수·한자 명칭을 표로 봐요.</li>
  </ul>
  <h3>PC에서</h3>
  <ul class="dots">
    <li><strong>끌어서 이동</strong>: 가계도 빈 곳을 마우스로 누른 채 끌면 움직여요.</li>
    <li><strong>휠로 확대·축소</strong>: 마우스 휠을 굴리면 커서가 있는 곳을 기준으로 커지고 작아져요. <kbd>Shift</kbd>+휠은 좌우 이동이에요.</li>
    <li><strong>미니맵</strong>: 오른쪽 아래 작은 지도에서 지금 보는 범위가 분홍 네모로 보여요. 누르거나 끌면 그 위치로 가요.</li>
    <li><strong>버튼</strong>: 위의 − / % / + 로도 확대·축소해요. %를 누르면 원래 크기로 돌아가요.</li>
    <li><strong>인물 보기</strong>: 카드를 클릭하면 상세 정보가 열려요.</li>
    <li><strong>이름 찾기</strong>: 이름 검색칸에 입력하면 그 사람 카드로 이동해요.</li>
  </ul>
  <h3>PC 키보드</h3>
  <p class="muted small">가계도 영역을 한 번 클릭하거나 Tab으로 들어간 뒤 써요.</p>
  <table class="keys">
    <tbody>
      <tr><th scope="row"><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd></th><td>이동 (<kbd>Shift</kbd>와 함께 누르면 크게 이동)</td></tr>
      <tr><th scope="row"><kbd>+</kbd> / <kbd>−</kbd></th><td>확대 / 축소</td></tr>
      <tr><th scope="row"><kbd>0</kbd></th><td>원래 크기 (100%)</td></tr>
      <tr><th scope="row"><kbd>Home</kbd></th><td>맨 위 어른 쪽으로</td></tr>
      <tr><th scope="row"><kbd>N</kbd></th><td>내 카드로</td></tr>
      <tr><th scope="row"><kbd>/</kbd></th><td>이름 검색칸으로</td></tr>
      <tr><th scope="row"><kbd>Tab</kbd> · <kbd>Enter</kbd></th><td>카드 하나씩 옮겨 다니기 · 상세 열기</td></tr>
    </tbody>
  </table>
  <h3>휴대폰에서</h3>
  <ul class="dots">
    <li><strong>이동</strong>: 가계도 안을 손가락으로 밀면 위아래·좌우로 움직여요.</li>
    <li><strong>확대·축소</strong>: 두 손가락으로 벌리거나 오므려요. − / + 버튼도 돼요.</li>
    <li><strong>미니맵</strong>: 오른쪽 아래 작은 지도를 누르면 그 위치로 바로 가요. 가려서 답답하면 지도 모서리의 접기 버튼으로 작게 접어 둘 수 있어요.</li>
    <li><strong>TOP 버튼</strong>: 미니맵 위의 TOP을 누르면 페이지 맨 위로 올라가요. 가계도 안에서는 손가락이 가계도를 움직여서 페이지가 잘 안 올라갈 때 써요.</li>
    <li><strong>호칭표 보기</strong>: 위의 <strong>호칭표</strong>를 누르면 목록으로 보여서 작은 화면에서 찾기 편해요.</li>
    <li><strong>인물 보기</strong>: 카드를 누르면 상세가 열리고, 사진은 옆으로 밀어서 넘겨 봐요.</li>
  </ul>`;
function openTreeGuide() {
  const body = openModal(`<h2>가계도 이용 안내</h2>${TREE_GUIDE_HTML}
    <div class="actions"><a class="btn ghost" href="help.html#tree-guide">도움말에서 보기</a><button type="button" class="btn primary" data-x>닫기</button></div>`);
  body.querySelector('[data-x]').onclick = closeModal;
}

function personBtn(p) {
  const me = p.id === state.profile?.person_id;
  const img = photoUrl(p);
  const k = kin.get(p.id);
  const isRef = k?.side === 'self';
  const cls = ['person', p.gender || '', p.is_deceased ? 'dead' : '', me ? 'me' : '', isRef ? 'ref' : ''].join(' ');
  const yrs = yearsText(p);
  const kinLabel = isRef ? '호칭 기준' : k?.term;
  const label = [p.name, genOf(p) ? `${genOf(p)}세` : '', isLeader(p) ? '반장' : '', kinLabel, me ? '(나)' : '', p.is_deceased ? '작고' : '', ageText(p), '상세 보기'].filter(Boolean).join(', ');
  return `<button type="button" class="${cls}" data-id="${esc(p.id)}" aria-label="${esc(label)}">
    <span class="ph">
      ${img ? `<img src="${esc(img)}" alt="">` : `<span class="avatar" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`}
      ${genBadge(genOf(p))}
      ${isLeader(p) ? `<span class="leader-badge" title="반장 (형제 대표 연락책)">${LEADER_ICON}</span>` : ''}
    </span>
    ${kinLabel ? `<span class="kin${isRef ? ' is-ref' : ''}">${esc(kinLabel)}</span>` : ''}
    <span class="nm">${esc(p.name)}${p.name_hanja ? ` <span class="hj" lang="zh">${esc(p.name_hanja)}</span>` : ''}</span>

    ${yrs ? `<span class="yr">${esc(yrs)}</span>` : ''}
    ${ageText(p) ? `<span class="yr">${esc(ageText(p))}</span>` : ''}
    ${mode === 'map' ? nearInfo(p, k, isRef) : ''}
  </button>`;
}

// 확장형: 가까이 확대했을 때만 보이는 정보 (촌수·반장·다가오는 생일)
function nearInfo(p, k, isRef) {
  const bits = [];
  if (!isRef && k?.chon != null) bits.push(`${k.chon}촌`);
  if (isLeader(p)) bits.push('반장');
  if (!p.is_deceased && p.birth_md) {
    const d = nextOccurrence(p.birth_md, p.birth_lunar);
    if (d) {
      const n = Math.round((d - today()) / 86400000);
      if (n <= 60) bits.push(n === 0 ? '오늘 생일' : `생일 D-${n}`);
    }
  }
  return bits.length ? `<span class="near" aria-hidden="true">${bits.map((b) => `<span>${esc(b)}</span>`).join('')}</span>` : '';
}

function nodeHtml(n) {
  const s2 = n.spouse2 || [];
  const wives = [n.spouse, ...s2].filter(Boolean);
  const head = wives.length
    ? `<div class="couple" role="group" aria-label="${esc([n.person, ...wives].map((x) => x.name).join('·'))} 부부">${personBtn(n.person)}${wives.map((w) =>
      `<span class="link" aria-hidden="true"></span>${s2.includes(w) ? `<span class="sp2-wrap"><span class="sp2-tag" aria-hidden="true">계배</span>${personBtn(w)}</span>` : personBtn(w)}`).join('')}</div>`
    : personBtn(n.person);
  return head + (n.children.length ? `<ul>${n.children.map((c) => `<li>${nodeHtml(c)}</li>`).join('')}</ul>` : '');
}

function drawTree() {
  const el = $('#tree');
  if (!el) return;
  const refId = computeKin();
  $('#refSelect').innerHTML = refOptions(refId);
  const list = mode === 'list';
  if (mode === 'lens') mode = 'tree';
  const alt = mode === 'twelve';
  $('#treeStage').hidden = list || alt;
  $('#kinList').hidden = !list;
  $('#altView').hidden = !alt;
  $$('.zoom button, #searchInput').forEach((b) => (b.disabled = list || alt));
  el.classList.toggle('lod', mode === 'map');
  el.dataset.lod = LOD(zoom);
  if (list) return drawKinList(refId);
  if (alt) {
    const box = $('#altView');
    $('#treeMeta').textContent = drawTwelve(box);
    return;
  }
  if (!state.persons.length) {
    el.innerHTML = `<p class="empty">아직 등록된 구성원이 없어요.<br>‘구성원 추가’로 가장 윗대 어른(증조할아버지)부터 등록해 보세요.</p>`;
    $('#treeMeta').textContent = '';
    return;
  }
  el.innerHTML = buildForest(state.persons, state.secondWives).map((n) => `<div class="root"><ul><li>${nodeHtml(n)}</li></ul></div>`).join('');
  const alive = state.persons.filter((p) => !p.is_deceased).length;
  const ref = state.byId.get(refId);
  $('#treeMeta').textContent = mode === 'map'
    ? '확장형: 멀리서는 세대 색 점, 보통 크기에서는 이름, 가까이 확대하면 사진·호칭·촌수·생일까지 보여요. (휠·두 손가락·＋/− 로 확대)'
    : `구성원 ${state.persons.length}명 (생존 ${alive}명) · ` +
      (ref ? `${ref.name} 기준 호칭으로 보고 있어요.` : '호칭 기준을 고르면 이름 위에 호칭이 나와요.');
  applySearch();
  requestAnimationFrame(() => updateMiniMap(true));
}

// ---------------- 호칭표 ----------------
function drawKinList(refId) {
  const box = $('#kinList');
  const ref = state.byId.get(refId);
  if (!ref) {
    box.innerHTML = '<p class="empty">위에서 호칭 기준 인물을 골라 주세요.</p>';
    $('#treeMeta').textContent = '';
    return;
  }
  const SIDE_ORDER = { self: 0, 친가: 1, 외가: 2, 시가: 3, 처가: 3, '배우자 쪽': 3 };
  const rows = state.persons
    .map((p) => ({ p, k: kin.get(p.id) }))
    .sort((a, b) => {
      if (!a.k || !b.k) return a.k ? -1 : b.k ? 1 : 0;
      return (SIDE_ORDER[a.k.side] ?? 9) - (SIDE_ORDER[b.k.side] ?? 9)
        || (a.k.chon ?? 99) - (b.k.chon ?? 99)
        || sortPersons(a.p, b.p);
    });
  $('#treeMeta').textContent = `${ref.name} 기준 · 이름을 누르면 상세 정보를 볼 수 있어요.`;
  box.innerHTML = `
    <div class="table-wrap"><table class="kin-table">
      <caption class="sr-only">${esc(ref.name)} 기준 가족 호칭표: 이름, 호칭, 촌수, 부를 때, 한자 명칭, 관계, 구분</caption>
      <thead><tr><th scope="col">이름</th><th scope="col">호칭</th><th scope="col">촌수</th><th scope="col">부를 때</th><th scope="col">한자 명칭</th><th scope="col">관계</th><th scope="col">구분</th></tr></thead>
      <tbody>${rows.map(({ p, k }) => `<tr${k?.side === 'self' ? ' class="ref-row"' : ''}>
        <th scope="row"><button type="button" class="linkish" data-pid="${esc(p.id)}">${esc(p.name)}</button>${p.name_hanja ? ` <span class="muted" lang="zh">${esc(p.name_hanja)}</span>` : ''}</th>
        <td><strong>${esc(k ? (k.side === 'self' ? '기준' : k.term) : '—')}</strong></td>
        <td class="nowrap">${k ? (k.side === 'self' ? '—' : k.chon != null ? `${k.chon}촌` : '인척') : '—'}</td>
        <td>${esc(k && k.side !== 'self' ? (k.call || k.term) : '')}</td>
        <td>${esc(k && k.side !== 'self' ? (k.alt || '—') : '')}</td>
        <td class="muted">${esc(k ? (k.side === 'self' ? '' : k.desc) : '연결된 관계 없음')}</td>
        <td class="nowrap">${esc(k && k.side !== 'self' ? k.side : '')}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <p class="meta">호칭은 표준 언어 예절을 따르되 집안·지역마다 다를 수 있어요. 형제 간 손위·손아래는 출생연도로 판단해요.</p>`;
}

function applySearch() {
  const q = $('#searchInput')?.value.trim();
  let first = null;
  $$('.person').forEach((b) => {
    const hit = !!q && state.byId.get(b.dataset.id)?.name.includes(q);
    b.classList.toggle('hit', hit);
    if (hit && !first) first = b;
  });
  first?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  updateMiniMap(true);
}

// ---------------- 상세 ----------------
const relBtn = (p) => (p ? `<button type="button" class="linkish" data-goto="${esc(p.id)}">${esc(p.name)}</button>` : '—');
const lock = (p, key) => {
  if (!p.can_edit || !p.vis) return '';
  if (CONTACT_KEYS.includes(key)) {
    const l = contactLevel(p.vis, key);
    return l === 'admin' ? ' <span class="tag">관리자만</span>' : l === 'family' ? ' <span class="tag">직계·관리자만</span>' : '';
  }
  if (key === 'birth' || key === 'death' || key === 'marriage') {
    const l = levelOf(p.vis, key);
    return l === 'year' ? ' <span class="tag">월일 비공개</span>' : l === 'none' ? ' <span class="tag">비공개</span>' : '';
  }
  return p.vis[key] === false ? ' <span class="tag">비공개</span>' : '';
};
const mdText = (md, lunar) => (md ? `${Number(md.slice(0, 2))}월 ${Number(md.slice(3))}일${lunar ? ' (음력)' : ''}` : '');

export function openDetail(id) {
  const p = state.byId.get(id);
  if (!p) return;
  logView('person', id);
  const refId = computeKin();
  const k = kin.get(id);
  const ref = state.byId.get(refId);
  const f = state.byId.get(p.father_id);
  const m = state.byId.get(p.mother_id);
  const s = state.byId.get(p.spouse_id);
  const sHus = state.byId.get(state.secondOf?.get(p.id)); // 내가 계배일 때 남편
  const sWives = state.secondWives?.get(p.id) || [];      // 내가 23세 남편일 때 계배
  const canSecond = isAdmin() && p.generation === 23 && p.gender === 'M';
  const kids = state.persons.filter((x) => x.father_id === p.id || x.mother_id === p.id).sort(sortPersons);
  const img = photoUrl(p);
  const row = (k, v, key) => (v ? `<dt>${k}</dt><dd>${v}${key ? lock(p, key) : ''}</dd>` : '');

  const body = openModal(`
    <div class="detail-head">
      ${img ? `<button type="button" class="photo-zoom" data-zoom="${esc(img)}" aria-label="${esc(p.name)} 사진 크게 보기"><img class="detail-photo" src="${esc(img)}" alt=""></button>` : `<span class="avatar lg" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`}
      <div>
        <h2>${esc(p.name)}${p.name_hanja ? ` <span class="hanja" lang="zh">${esc(p.name_hanja)}</span>` : ''}${p.id === state.profile.person_id ? ' <span class="tag">나</span>' : ''}${isLeader(p) ? ` <span class="tag leader-tag">${LEADER_ICON}반장</span>` : ''}</h2>
        <p class="muted">${esc([p.generation ? `${p.generation}세(世)` : '', p.gender === 'M' ? '남' : p.gender === 'F' ? '여' : '', yearsText(p), ageText(p)].filter(Boolean).join(' · '))}</p>
      </div>
    </div>
    <div class="gallery" id="pGallery" hidden></div>
    ${ref && k && k.side !== 'self' ? `<div class="kin-box">
      <p class="kin-ref muted small">${esc(ref.name)} 기준</p>
      <dl class="kin-kv">
        <dt>호칭</dt><dd><strong>${esc(k.term)}</strong></dd>
        <dt>촌수</dt><dd>${k.chon != null ? `${k.chon}촌` : '인척'}</dd>
        <dt>부를 때</dt><dd>${esc(k.call || k.term)}</dd>
        <dt>한자 명칭</dt><dd>${esc(k.alt || '—')}</dd>
        <dt>관계</dt><dd>${esc(k.desc)}</dd>
      </dl>
    </div>` : ''}
    <dl class="kv">
      ${row('출생', esc([p.birth_year ? `${p.birth_year}년` : '', mdText(p.birth_md, p.birth_lunar), birthTimeText(p.birth_time)].filter(Boolean).join(' ')), 'birth')}
      ${row('출생 순서', p.sort_order > 0 ? esc(BIRTH_ORDER[p.sort_order - 1] || p.sort_order + '째') : '')}
      ${row('결혼', esc([p.marriage_year ? `${p.marriage_year}년` : '', mdText(p.marriage_md, false), s && p.marriage_year ? `(배우자 ${s.name})` : ''].filter(Boolean).join(' ')), 'marriage')}
      ${p.is_deceased ? row('기일', esc([p.death_year ? `${p.death_year}년` : '', mdText(p.death_md, p.death_lunar)].filter(Boolean).join(' ')), 'death') : ''}
      ${p.is_deceased ? row('별세 장소', esc(p.death_place), 'death') : ''}
      ${row('거주지', esc(p.region), 'region')}
      ${row('휴대전화', p.phone ? secretVal('휴대전화', maskPhone(p.phone), `<a href="tel:${esc(p.phone.replace(/[^0-9+]/g, ''))}">${esc(p.phone)}</a>`) : '', 'phone')}
      ${row('이메일', p.email ? secretVal('이메일', maskEmail(p.email), `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`) : '', 'email')}
      ${row('카카오톡', p.kakao_id ? secretVal('카카오톡 ID', maskText(p.kakao_id), esc(p.kakao_id)) : '', 'kakao')}
      <dt>아버지</dt><dd>${f ? relBtn(f) : p.father_name ? `${esc(p.father_name)} <span class="muted">(가계도 밖)</span>` : '—'}</dd>
      <dt>어머니</dt><dd>${m ? relBtn(m) : p.mother_name ? `${esc(p.mother_name)} <span class="muted">(가계도 밖)</span>` : '—'}</dd>
      ${s ? `<dt>배우자</dt><dd>${relBtn(s)}</dd>` : ''}
      ${sWives.length ? `<dt>계배</dt><dd>${sWives.map(relBtn).join(', ')}</dd>` : ''}
      ${sHus ? `<dt>배우자</dt><dd>${relBtn(sHus)} <span class="muted">(계배)</span></dd>` : ''}
      ${kids.length ? `<dt>자녀</dt><dd>${kids.map(relBtn).join(', ')}</dd>` : ''}
    </dl>
    ${p.bio ? `<p class="note">${nl2br(p.bio)}</p>` : ''}
    ${ddayHtml(p)}
    <div class="actions">
      ${isAdmin() ? `<button type="button" class="btn danger" data-act="delete">삭제</button>` : ''}
      ${p.can_edit ? `<button type="button" class="btn" data-act="history">변경 이력</button>` : ''}
      ${refId !== p.id ? `<button type="button" class="btn" data-act="setref">이 사람 기준으로 호칭 보기</button>` : ''}
      <button type="button" class="btn" data-act="child">자녀 추가</button>
      ${!s && !sHus ? `<button type="button" class="btn" data-act="spouse">배우자 추가</button>` : ''}
      ${canSecond ? `<button type="button" class="btn" data-act="second">계배 연결</button>` : ''}
      ${p.can_edit ? `<button type="button" class="btn primary" data-act="edit">수정</button>` : ''}
      <button type="button" class="btn ghost" data-act="close">닫기</button>
    </div>`);

  mountGallery(body.querySelector('#pGallery'), p);
  body.onclick = async (e) => {
    const zb = e.target.closest('[data-zoom]');
    if (zb) return openLightbox(zb.dataset.zoom, p.name);
    const go = e.target.closest('[data-goto]');
    if (go) return openDetail(go.dataset.goto);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') return closeModal();
    if (act === 'setref') {
      setRef(p.id);
      closeModal();
      toast(`${p.name} 기준 호칭으로 바꿨어요`);
      if ($('#tree')) drawTree();
      else location.hash = '#/family';
      return;
    }
    if (act === 'edit') return openEdit(p);
    if (act === 'history') return openHistory(p);
    if (act === 'child') {
      const father = p.gender === 'F' ? s : p;
      const mother = p.gender === 'F' ? p : s;
      const g = (father || mother)?.generation ?? p.generation;
      return openEdit(null, { father_id: father?.id, mother_id: mother?.id, generation: g ? g + 1 : null });
    }
    if (act === 'second') return editSecond(p);
    if (act === 'spouse') return openEdit(null, { spouse_id: p.id, gender: p.gender === 'M' ? 'F' : p.gender === 'F' ? 'M' : null, marriage_year: p.marriage_year, marriage_md: p.marriage_md });
    if (act === 'delete') {
      if (!confirmBox(`${p.name} 님을 가계도에서 삭제할까요?\n부모·배우자·자녀 연결도 함께 끊어집니다.\n(변경 로그에는 기록이 남아요)`)) return;
      const { error } = await sb.from('persons').delete().eq('id', p.id);
      if (error) return toast(error.message, true);
      // 대표·추가 사진 파일 모두 정리
      const { data: files } = await sb.storage.from('photos').list(p.id);
      const paths = (files || []).map((f) => `${p.id}/${f.name}`);
      if (p.photo_path && !paths.includes(p.photo_path)) paths.push(p.photo_path);
      if (paths.length) await sb.storage.from('photos').remove(paths);
      closeModal();
      toast('삭제했어요');
      await refresh();
    }
  };
}

// ---------------- 디데이 ----------------
const TONE = { 은혼식: 'b-silver', 진주혼식: 'b-pearl', 금혼식: 'b-gold', 회혼례: 'b-red' };
function ddayHtml(p) {
  const items = [];
  const t = today();
  const dd = (d) => { const n = Math.round((d - t) / 86400000); return n === 0 ? '오늘' : `D-${n}`; };
  const add = (label, start, verb, extra = '') => {
    if (!start || start > t) return;
    const n = dayCount(start);
    const ms = nextMilestone(start);
    items.push(`<li><span class="dd-label">${label}</span>
      <strong>${verb} 지 ${n.toLocaleString()}일째</strong>
      <span class="muted">${start.getFullYear()}. ${fmtMD(start)}부터 · 다음 ${ms.days.toLocaleString()}일: ${ms.date.getFullYear()}. ${fmtMD(ms.date)}</span>
      ${extra}</li>`);
  };
  const birth = solarDate(p.birth_year, p.birth_md, p.birth_lunar);
  const marry = solarDate(p.marriage_year, p.marriage_md, false);
  const death = p.is_deceased ? solarDate(p.death_year, p.death_md, p.death_lunar) : null;
  if (birth && !p.is_deceased) {
    const big = nextBigDay(p.birth_year, p.birth_md, p.birth_lunar, AGE_MILESTONES);
    add('출생', birth, '태어난', big
      ? `<span class="dd-next">다음 큰 생신: <span class="badge big">${big.name}</span> 만 ${big.n}세 · ${big.date.getFullYear()}. ${fmtMD(big.date)} (${dd(big.date)})</span>` : '');
  }

  // 결혼: 결혼 데이터가 있으면 표시 (월일이 있으면 날수·다음 결혼기념일, 연도만 있으면 햇수)
  // 부부 중 한 분이라도 작고했으면: 다음 결혼기념일 대신 함께한 날만
  const sp = state.byId.get(p.spouse_id);
  const ends = [p, sp].filter((x) => x?.is_deceased).map((x) => solarDate(x.death_year, x.death_md, x.death_lunar)).filter(Boolean);
  const together = ends.length ? new Date(Math.min(...ends)) : null;
  if (marry && (together || [p, sp].some((x) => x?.is_deceased))) {
    if (together && together > marry) {
      const days = Math.round((together - marry) / 86400000) + 1;
      items.push(`<li><span class="dd-label">결혼</span>
        <strong>함께한 날 ${days.toLocaleString()}일</strong>
        <span class="muted">${marry.getFullYear()}. ${fmtMD(marry)} ~ ${together.getFullYear()}. ${fmtMD(together)}</span></li>`);
    } else {
      items.push(`<li><span class="dd-label">결혼</span><strong>${marry.getFullYear()}. ${fmtMD(marry)} 결혼</strong></li>`);
    }
  } else if (marry) {
    const next = nextOccurrence(p.marriage_md, false);
    const years = next ? next.getFullYear() - p.marriage_year : null;
    const nm = years > 0 ? weddingMilestone(years) : null;
    const big = nextBigDay(p.marriage_year, p.marriage_md, false, WEDDING_MILESTONES);
    let extra = next && years > 0
      ? `<span class="dd-next">다음 결혼기념일: <strong>${years}주년</strong>${nm ? ` <span class="badge big ${TONE[nm] || ''}">${nm}</span>` : ''} · ${next.getFullYear()}. ${fmtMD(next)} (${dd(next)})</span>`
      : '';
    if (big && !nm) extra += `<span class="dd-next">다음 큰 결혼기념일: <span class="badge big ${TONE[big.name] || ''}">${big.name}</span> ${big.n}주년 · ${big.date.getFullYear()}. ${fmtMD(big.date)} (${dd(big.date)})</span>`;
    add('결혼', marry, '결혼한', extra);
  } else if (p.marriage_year && p.marriage_year <= t.getFullYear()) {
    const y = t.getFullYear() - p.marriage_year;
    items.push(`<li><span class="dd-label">결혼</span>
      <strong>결혼 ${y > 0 ? `${y}년째` : '올해'}</strong>
      <span class="muted">${p.marriage_year}년 결혼 · 결혼기념일(월일)을 넣으면 날수와 다음 기념일을 계산해요</span></li>`);
  }

  if (death) add('작고', death, '돌아가신');
  if (!items.length) return '';
  return `<details class="dday-box"><summary>디데이 보기</summary><ul>${items.join('')}</ul>
    <p class="muted small">시작일을 1일째로 세요. 음력은 해당 연도 양력으로 바꿔 계산해요. 연도와 월일이 모두 보일 때만 날수를 계산해요.</p></details>`;
}

// ---------------- 변경 이력 ----------------
const FIELD_LABEL = {
  name: '이름', name_hanja: '한자 이름', generation: '세(世)', death_place: '별세 장소', gender: '성별', birth_year: '출생연도', birth_md: '출생월일', birth_lunar: '출생 음력', birth_time: '생시',
  is_deceased: '작고', death_year: '사망연도', death_md: '기일', death_lunar: '기일 음력',
  marriage_year: '결혼연도', marriage_md: '결혼기념일',
  father_name: '아버지(직접 입력)', mother_name: '어머니(직접 입력)',
  father_id: '아버지', mother_id: '어머니', spouse_id: '배우자', bio: '소개', photo_path: '사진',
  phone: '휴대전화', region: '거주지', email: '이메일', kakao_id: '카카오톡', vis: '공개 설정', sort_order: '출생 순서',
  consent_version: '약관 버전', terms_agreed_at: '이용약관 동의', privacy_agreed_at: '개인정보 동의', age14_confirmed: '만 14세 이상 확인',
};
export const fieldLabel = (k) => FIELD_LABEL[k] || k;

async function openHistory(p) {
  const { data, error } = await sb.from('change_logs').select('*').eq('record_id', p.id).order('changed_at', { ascending: false }).limit(100);
  if (error) return toast(error.message, true);
  const show = (v, k) => {
    if (v == null || v === '') return '—';
    if (/_id$/.test(k)) return esc(state.byId.get(v)?.name || '(삭제된 인물)');
    if (k === 'vis') {
      const LV = { full: '월일까지', year: '연도만', none: '비공개', all: '공개', family: '직계·관리자만', admin: '관리자만' };
      const NM = { birth: '출생', death: '사망', marriage: '결혼', kakao: '카카오톡' };
      return esc(Object.entries(v).map(([a, b]) => `${NM[a] || fieldLabel(a)}:${typeof b === 'string' ? LV[b] || b : b ? '공개' : '비공개'}`).join(', '));
    }
    if (k === 'photo_path') return '사진 변경';
    return esc(typeof v === 'object' ? JSON.stringify(v) : v);
  };
  const items = (data || []).map((l) => {
    const head = `<strong>${esc(l.changed_by_name || '—')}</strong> · ${esc(fmtDateTime(l.changed_at))} · ${l.action === 'INSERT' ? '등록' : l.action === 'DELETE' ? '삭제' : '수정'}`;
    const rows = l.action === 'UPDATE'
      ? (l.changed_fields || []).map((k) => `<li>${esc(fieldLabel(k))}: ${show(l.old_data?.[k], k)} → ${show(l.new_data?.[k], k)}</li>`).join('')
      : '';
    return `<li class="log">${head}${rows ? `<ul>${rows}</ul>` : ''}</li>`;
  });
  const body = openModal(`
    <h2>${esc(p.name)} 변경 이력</h2>
    ${items.length ? `<ul class="logs">${items.join('')}</ul>` : '<p class="muted">기록이 없어요.</p>'}
    <div class="actions"><button type="button" class="btn" data-back>돌아가기</button></div>`);
  body.querySelector('[data-back]').onclick = () => openDetail(p.id);
}

// ---------------- 추가 / 수정 ----------------
const OPT_FIELDS = [
  ['phone', '휴대전화', 'phone', 'tel', '010-0000-0000'],
  ['region', '거주지역', 'region', 'text', '예: 서울 강남구'],
  ['email', '이메일', 'email', 'email', ''],
  ['kakao_id', '카카오톡 ID', 'kakao', 'text', ''],
];
// 연락처 공개 범위: 공개 / 직계·관리자만 / 관리자만(+본인)
const CONTACT_KEYS = ['phone', 'email', 'kakao'];
const CONTACT_LEVELS = [['all', '공개'], ['family', '직계·관리자만'], ['admin', '관리자만']];
const contactLevel = (vis, k) => {
  const v = vis?.[k];
  return typeof v === 'string' ? v : v === true ? 'all' : 'family';
};
// 관리자만 공개인 연락처는 관리자·본인만 보고 고칠 수 있음
const contactLocked = (p, k) => !!p && !isAdmin() && p.id !== state.profile?.person_id && contactLevel(p.vis, k) === 'admin';
const DEFAULT_VIS = { photo: true, birth: 'full', death: 'full', marriage: 'full', region: true, phone: 'family', email: 'family', kakao: 'family' };
const LEVELS = [['full', '월일까지 공개'], ['year', '연도만 공개'], ['none', '비공개']];
// 예전 형식(birth_md: true/false) 호환
const levelOf = (vis, k) => vis?.[k] || (vis?.[`${k}_md`] === false ? 'year' : 'full');
const levelSel = (k, label, vis) => `<label class="lvl">공개 범위
  <select name="vis_${k}" aria-label="${label} 정보 공개 범위">${LEVELS.map(([val, t]) =>
    `<option value="${val}" ${levelOf(vis, k) === val ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;

// ---------- 인물 검색 선택 (아버지·어머니·배우자) ----------
const personLabel = (x) => `${x.name}${x.name_hanja ? ' ' + x.name_hanja : ''}${x.birth_year ? ` (${x.birth_year})` : ''}`;
// 배우자(며느리·사위 등)만 가계도에 없는 부모 이름을 직접 입력할 수 있음
const curHtml = (cur, text) => cur ? esc(personLabel(cur))
  : text ? `${esc(text)} <span class="tag">직접입력</span>` : '<span class="muted">미입력</span>';
function pickerField(name, label, value, text = '', allowFree = false) {
  const cur = state.byId.get(value);
  const free = name !== 'spouse_id';
  const has = cur || text;
  return `<div class="picker" data-name="${name}">
    <span class="pk-label" id="pk-${name}-l">${label}</span>
    <input type="hidden" name="${name}" value="${esc(value || '')}">
    ${free ? `<input type="hidden" name="${name.replace('_id', '_name')}" value="${esc(cur ? '' : text || '')}">` : ''}
    <div class="pk-current">
      <span class="pk-val" aria-live="polite">${curHtml(cur, text)}</span>
      <button type="button" class="btn sm" data-pk-open aria-expanded="false" aria-describedby="pk-${name}-l">${has ? '변경' : '선택'}</button>
      ${free ? `<button type="button" class="btn sm" data-pk-direct>직접입력</button>` : ''}
      <button type="button" class="btn sm ghost" data-pk-clear ${has ? '' : 'hidden'}>지우기</button>
    </div>
    <div class="pk-panel" hidden>
      <input type="search" class="pk-q" placeholder="이름·한자·출생연도로 검색" aria-label="${label} 검색">
      <ul class="pk-list"></ul>
      ${free ? `<div class="pk-free">
        <label>직접입력 (배우자만) <span class="muted">· 가계도에 없는 ${label} 이름</span>
          <span class="pk-free-row"><input type="text" class="pk-free-in" placeholder="예: 김철수">
          <button type="button" class="btn sm" data-pk-free>입력</button></span></label>
      </div>` : ''}
    </div>
  </div>`;
}
// 부모 후보: 저장된 세(世)의 바로 윗대만 (27세 → 26세). 세가 없으면 배우자의 세로 판단
const genOf = (x) => x.generation ?? state.byId.get(x.spouse_id)?.generation ?? null;
function setupPickers(form, selfId, selfGen) {
  const upper = (x) => selfGen == null || genOf(x) === selfGen - 1;
  const filters = {
    father_id: (x) => x.gender !== 'F' && upper(x),
    mother_id: (x) => x.gender !== 'M' && upper(x),
    spouse_id: () => true,
  };
  form.querySelectorAll('.picker').forEach((pk) => {
    const name = pk.dataset.name;
    const hidden = pk.querySelector(`input[name=${name}]`);
    const textEl = pk.querySelector(`input[name=${name.replace('_id', '_name')}]`);
    const panel = pk.querySelector('.pk-panel');
    const q = pk.querySelector('.pk-q');
    const list = pk.querySelector('.pk-list');
    const openBtn = pk.querySelector('[data-pk-open]');
    const clearBtn = pk.querySelector('[data-pk-clear]');
    const set = (id, text = '') => {
      hidden.value = id || '';
      if (textEl) textEl.value = id ? '' : text;
      const fi = pk.querySelector('.pk-free-in');
      if (fi) fi.value = id ? '' : text;
      const cur = state.byId.get(id);
      pk.querySelector('.pk-val').innerHTML = curHtml(cur, textEl ? text : '');
      openBtn.textContent = cur || text ? '변경' : '선택';
      clearBtn.hidden = !(cur || text);
    };
    pk._set = set;
    pk._val = () => hidden.value || (textEl?.value || '');
    const freeIn = pk.querySelector('.pk-free-in');
    const applyFree = () => {
      const t = freeIn.value.trim();
      if (!t) return freeIn.focus();
      set(null, t);
      toggle(false);
      openBtn.focus();
    };
    if (freeIn) {
      pk.querySelector('[data-pk-free]').onclick = applyFree;
      freeIn.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyFree(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false); openBtn.focus(); }
      };
    }
    const draw = () => {
      const t = q.value.trim();
      const rows = state.persons
        .filter((x) => x.id !== selfId && filters[name](x))
        .filter((x) => !t || x.name.includes(t) || (x.name_hanja || '').includes(t) || String(x.birth_year || '').includes(t))
        .sort(sortPersons);
      const shown = rows.slice(0, 40);
      const none = `<li><button type="button" class="pk-none" data-pick="" ${!hidden.value && !textEl?.value ? 'aria-current="true"' : ''}>미입력 <span class="muted">· 비워 두기</span></button></li>`;
      const genNote = name === 'spouse_id' ? ''
        : selfGen != null ? `<li class="muted pk-more">${selfGen}세 기준 바로 윗대(${selfGen - 1}세) 분들만 보여요.</li>`
        : `<li class="muted pk-more">세(世)를 입력해 저장하면 바로 윗대 분들만 추려서 보여드려요.</li>`;
      list.innerHTML = none + genNote + (shown.length
        ? shown.map((x) => {
          const f = state.byId.get(x.father_id);
          const m = state.byId.get(x.mother_id);
          const sub = [x.generation ? `${x.generation}세` : '', f || m ? `부모 ${[f?.name, m?.name].filter(Boolean).join('·')}` : ''].filter(Boolean).join(' · ');
          return `<li><button type="button" data-pick="${esc(x.id)}" ${x.id === hidden.value ? 'aria-current="true"' : ''}>
            <strong>${esc(personLabel(x))}</strong>${sub ? ` <span class="muted">${esc(sub)}</span>` : ''}</button></li>`;
        }).join('') + (rows.length > shown.length ? `<li class="muted pk-more">${rows.length - shown.length}명 더 있어요. 검색어를 더 입력해 주세요.</li>` : '')
        : `<li class="muted pk-more">검색 결과가 없어요.${freeIn ? ' 아래 직접입력 (배우자만)에 이름을 적어 주세요.' : ' 먼저 가계도에 등록해 주세요.'}</li>`);
    };
    const toggle = (open) => {
      panel.hidden = !open;
      openBtn.setAttribute('aria-expanded', String(open));
      if (open) { q.value = ''; if (freeIn) freeIn.value = textEl?.value || ''; draw(); q.focus(); }
    };
    openBtn.onclick = () => toggle(panel.hidden);
    const directBtn = pk.querySelector('[data-pk-direct]');
    if (directBtn) directBtn.onclick = () => { toggle(true); freeIn.focus(); freeIn.select(); };
    clearBtn.onclick = () => { set(null); openBtn.focus(); };
    q.oninput = draw;
    q.onkeydown = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false); openBtn.focus(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); }
      if (e.key === 'Enter') { e.preventDefault(); list.querySelector(q.value.trim() ? '[data-pick]:not([data-pick=""])' : 'button')?.click(); }
    };
    list.onkeydown = (e) => {
      const btns = [...list.querySelectorAll('button')];
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)]?.focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i <= 0 ? q : btns[i - 1]).focus(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false); openBtn.focus(); }
    };
    list.onclick = (e) => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      set(b.dataset.pick || null);
      // 아버지·어머니는 부부: 한쪽을 고르면 비어 있는 다른 쪽을 그 배우자로 채움
      const other = { father_id: 'mother_id', mother_id: 'father_id' }[name];
      const chosen = state.byId.get(b.dataset.pick);
      const opk = other && form.querySelector(`.picker[data-name="${other}"]`);
      const sp = chosen && (state.byId.get(chosen.spouse_id) || state.persons.find((x) => x.spouse_id === chosen.id));
      if (opk && sp && !opk._val()) {
        opk._set(sp.id);
        toast(`${other === 'mother_id' ? '어머니' : '아버지'}를 ${sp.name} 님으로 함께 채웠어요`);
      }
      toggle(false);
      openBtn.focus();
    };
  });
}

function options(excludeId, value, filter = () => true) {
  return `<option value="">— 없음 —</option>` + state.persons
    .filter((x) => x.id !== excludeId && filter(x))
    .sort(sortPersons)
    .map((x) => `<option value="${esc(x.id)}" ${x.id === value ? 'selected' : ''}>${esc(x.name)}${x.birth_year ? ` (${x.birth_year})` : ''}</option>`)
    .join('');
}
const visBox = (key, vis) =>
  `<label class="vis"><input type="checkbox" name="vis_${key}" ${vis[key] ? 'checked' : ''}> 공개</label>`;

export function openEdit(p, preset = {}, opts = {}) {
  const v = { ...(p || {}), ...preset };
  const vis = { ...DEFAULT_VIS, ...(p?.vis || {}) };
  const img = photoUrl(p);
  const body = openModal(`
    <form id="personForm" novalidate>
      <h2>${esc(opts.title || (p ? p.name + ' 정보 수정' : '구성원 추가'))}</h2>

      <fieldset><legend>기본 정보</legend>
        <div class="grid2">
          <label>이름 <span class="req">(필수)</span><input type="text" name="name" required value="${esc(v.name)}"></label>
          <label>한자 이름 <input type="text" name="name_hanja" lang="zh" placeholder="예: 宋承賢" value="${esc(v.name_hanja)}"></label>
        </div>
        <div class="grid2">
          <label>세(世) <input type="number" name="generation" inputmode="numeric" min="1" max="99" placeholder="예: 25" value="${esc(v.generation)}"></label>
        </div>
        <div class="radios" role="radiogroup" aria-label="성별 (필수)" id="genderGroup">
          <span class="radios-label">성별 <span class="req">(필수)</span></span>
          <label><input type="radio" name="gender" value="M" ${v.gender === 'M' ? 'checked' : ''}> 남</label>
          <label><input type="radio" name="gender" value="F" ${v.gender === 'F' ? 'checked' : ''}> 여</label>
        </div>
        <div class="date-row">
          <label>출생연도 <input type="number" name="birth_year" inputmode="numeric" min="1700" max="2200" placeholder="예: 1925" value="${esc(v.birth_year)}"></label>
          <label>출생월일 <input type="text" name="birth_md" inputmode="numeric" placeholder="MM-DD (예: 03-15)" value="${esc(v.birth_md)}"></label>
          <label class="vis"><input type="checkbox" name="birth_lunar" ${v.birth_lunar ? 'checked' : ''}> 음력</label>
          ${levelSel('birth', '출생', vis)}
        </div>
        <label class="time-lbl">생시 (태어난 시각, 선택) <input type="time" name="birth_time" value="${esc(v.birth_time)}">
          <span class="muted small">쌍둥이처럼 같은 날 태어난 형제의 위아래를 정할 때 써요.</span></label>
        <label class="time-lbl">출생 순서 (형제 중 몇째, 선택)
          <select name="sort_order">
            <option value="0">선택 안 함 (생일순)</option>
            ${BIRTH_ORDER.map((t, i) => `<option value="${i + 1}" ${Number(v.sort_order) === i + 1 ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
          <span class="muted small">형제가 모두 출생 순서를 넣으면 그 순서로, 아니면 생일순으로 놓여요. 호칭(형·동생)에도 쓰여요.</span></label>
        <label class="check"><input type="checkbox" name="is_deceased" ${v.is_deceased ? 'checked' : ''}> 작고하셨어요</label>
        <div class="death" ${v.is_deceased ? '' : 'hidden'}>
          <div class="date-row">
            <label>사망연도 <input type="number" name="death_year" inputmode="numeric" min="1700" max="2200" value="${esc(v.death_year)}"></label>
            <label>기일 (사망월일) <input type="text" name="death_md" inputmode="numeric" placeholder="MM-DD" value="${esc(v.death_md)}"></label>
            <label class="vis"><input type="checkbox" name="death_lunar" ${v.death_lunar ? 'checked' : ''}> 음력</label>
            ${levelSel('death', '사망', vis)}
          </div>
          <label>별세 장소 <input type="text" name="death_place" placeholder="예: 전북 전주시 완산구 풍남동 3가" value="${esc(v.death_place)}"></label>
        </div>
      </fieldset>

      ${p ? '' : `<div class="step-save">
        <button type="submit" class="btn primary">1단계 저장</button>
        <span class="muted small">기본 정보를 저장하면 아래 가족 관계를 고를 수 있어요.</span>
      </div>`}
      <fieldset class="rel-set${p ? '' : ' locked'}" id="relSet"><legend>가족 관계</legend>
        ${p ? '' : `<p class="note rel-lock">위의 <strong>1단계 저장</strong>을 누르면 아버지·어머니·배우자를 고를 수 있어요.
          저장하면 이 화면이 다시 열리고, 저장한 세(世)를 기준으로 윗대 분들만 부모 목록에 나와요.</p>`}
        ${pickerField('father_id', '아버지', v.father_id, v.father_name, !!v.spouse_id)}
        ${pickerField('mother_id', '어머니', v.mother_id, v.mother_name, !!v.spouse_id)}
        ${pickerField('spouse_id', '배우자', v.spouse_id)}
        <div class="date-row">
          <label>결혼연도 <input type="number" name="marriage_year" inputmode="numeric" min="1700" max="2200" value="${esc(v.marriage_year)}"></label>
          <label>결혼기념일 (월일) <input type="text" name="marriage_md" inputmode="numeric" placeholder="MM-DD" value="${esc(v.marriage_md)}"></label>
          <span></span>
          ${levelSel('marriage', '결혼', vis)}
        </div>
        <p class="muted small">결혼 정보는 배우자에게도 똑같이 저장돼요.</p>
        ${p && parentKey(p) ? (() => {
          const cur = state.byId.get(state.leaders?.get(parentKey(p)));
          return `<div class="leader-row">
          <label class="check"><input type="checkbox" name="is_leader" ${isLeader(p) ? 'checked' : ''}> <span class="leader-ico">${LEADER_ICON}</span> <strong>반장</strong> (형제 대표 연락책)</label>
          <p class="muted small">부모 아래 형제 중 한 명만 반장이에요. ${cur && cur.id !== p.id ? `지금 반장은 <strong>${esc(cur.name)}</strong> 님이에요. 체크하고 저장하면 이 사람으로 바뀌어요.` : '체크하고 저장하면 반장이 돼요. 나중에 다른 형제가 체크하면 그 사람으로 바뀌어요.'}</p>
        </div>`; })() : ''}
        ${p ? `<p class="hint-row"><strong>자녀</strong> ${esc(state.persons.filter((x) => x.father_id === p.id || x.mother_id === p.id).sort(sortPersons).map((x) => x.name).join(', ') || '없음')}
          <span class="muted">· 자녀는 각 자녀 정보의 아버지·어머니로 자동 연결돼요. 새 자녀는 상세 화면의 ‘자녀 추가’로 등록하세요.</span></p>` : ''}
      </fieldset>

      <fieldset><legend>선택 정보 <span class="muted">· 사진·거주지역은 ‘공개’를 끄면 관리자·직계만, 연락처는 공개 범위에서 골라요</span></legend>
        <div class="opt photo-row">
          ${img ? `<img class="thumb" src="${esc(img)}" alt="현재 사진">` : ''}
          <label>사진 <span class="muted">(JPG·PNG 등 일반 이미지, 최대 10MB, GIF 불가)</span>
            <input type="file" name="photo" accept="${PHOTO_ACCEPT}"></label>
          ${visBox('photo', vis)}
        </div>
        ${img ? `<label class="check"><input type="checkbox" name="photo_remove"> 현재 사진 삭제</label>` : ''}
        <div class="extra-photos">
          <p class="ep-title"><strong>추가 사진</strong> <span class="muted">최대 ${EXTRA_MAX}장 · 대표 사진과 함께 상세 화면에서 옆으로 넘겨 볼 수 있어요</span></p>
          <ul class="ep-list" id="epList"></ul>
          <label>추가 사진 올리기 <span class="muted" id="epLeft"></span>
            <input type="file" name="photo_extra" accept="${PHOTO_ACCEPT}" multiple></label>
        </div>
        ${OPT_FIELDS.map(([f, label, key, type, ph]) => {
          if (!CONTACT_KEYS.includes(key)) return `
          <div class="opt">
            <label>${label} <input type="${type}" name="${f}" placeholder="${ph}" value="${esc(v[f])}"></label>
            ${visBox(key, vis)}
          </div>`;
          const locked = contactLocked(p, key);
          const lv = contactLevel(vis, key);
          return `
          <div class="opt">
            <label>${label} ${(() => {
              const inp = `<input type="${type}" name="${f}" placeholder="${locked ? '관리자에게만 공개된 정보예요' : ph}" value="${locked ? '' : esc(v[f])}" ${locked ? 'disabled' : ''} autocomplete="off">`;
              return locked || !v[f] ? inp : secretInput(label, inp); // 값이 있으면 가려 두고 눈 아이콘으로 보기
            })()}</label>
            <label class="lvl">공개 범위
              <select name="vis_${key}" aria-label="${label} 공개 범위" ${locked ? 'disabled' : ''}>${CONTACT_LEVELS.map(([val, t]) =>
                `<option value="${val}" ${lv === val ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          </div>`;
        }).join('')}
        <label>소개·메모 <textarea name="bio" rows="3">${esc(v.bio)}</textarea></label>
      </fieldset>

      <p class="msg" id="formMsg" role="alert"></p>
      <div class="actions">
        <button type="button" class="btn ghost" data-cancel>취소</button>
        <button type="submit" class="btn primary">저장</button>
      </div>
    </form>`, { wide: true });

  const form = body.querySelector('#personForm');
  setupPickers(form, p?.id, p ? p.generation : undefined);
  if (!p) form.querySelectorAll('#relSet .picker button').forEach((b) => (b.disabled = true));
  if (opts.focusRel) setTimeout(() => form.querySelector('#relSet').scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
  form.is_deceased.onchange = () => (form.querySelector('.death').hidden = !form.is_deceased.checked);
  form.photo.onchange = () => {
    const f = form.photo.files[0];
    const err = f && checkPhoto(f);
    form.querySelector('#formMsg').textContent = err || '';
    if (err) form.photo.value = '';
  };
  // 추가 사진 목록
  form._extras = [];
  const epLeft = () => {
    const keep = form._extras.filter((x) => !form.querySelector(`[name="ep_del"][value="${x.id}"]`)?.checked).length;
    const left = Math.max(0, EXTRA_MAX - keep);
    form.querySelector('#epLeft').textContent = `(${left}장 더 올릴 수 있어요)`;
    form.photo_extra.disabled = left === 0;
    return left;
  };
  form._epLeft = epLeft;
  loadExtraPhotos(p?.id).then((list) => {
    form._extras = list;
    form.querySelector('#epList').innerHTML = list.map((x, i) => `<li>
      <img src="${esc(x.url)}" alt="추가 사진 ${i + 1}">
      <label class="check sm"><input type="checkbox" name="ep_del" value="${esc(x.id)}"> 삭제</label></li>`).join('');
    form.querySelectorAll('[name="ep_del"]').forEach((c) => (c.onchange = epLeft));
    epLeft();
  });
  form.photo_extra.onchange = () => {
    const files = [...form.photo_extra.files];
    const bad = files.map(checkPhoto).find(Boolean);
    const left = epLeft();
    const msg = bad || (files.length > left ? `추가 사진은 ${left}장까지 더 올릴 수 있어요.` : '');
    form.querySelector('#formMsg').textContent = msg;
    if (msg) form.photo_extra.value = '';
  };
  form.querySelector('[data-cancel]').onclick = () => (p && !opts.afterSave ? openDetail(p.id) : closeModal());
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btns = [...form.querySelectorAll('button[type=submit]')];
    if (btns.some((b) => b.disabled)) return;
    btns.forEach((b) => (b.disabled = true));
    try { await savePerson(form, p, opts); }
    catch (err) { showSaveError(form, friendlyError(err)); console.error(err); }
    finally { btns.forEach((b) => b.isConnected && (b.disabled = false)); }
  };
}

// 저장 실패 안내: 폼 아래 빨간 안내 + 토스트 + 해당 칸으로 이동
function showSaveError(form, text, el) {
  const msg = form.querySelector('#formMsg');
  msg.textContent = '저장하지 못했어요. ' + text;
  msg.classList.add('err');
  toast('저장하지 못했어요: ' + text, true);
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); }
  else msg.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
// 서버·네트워크 오류를 알아듣기 쉬운 말로
function friendlyError(err) {
  const m = String(err?.message || err || '');
  if (/Failed to fetch|NetworkError|network/i.test(m)) return '인터넷 연결을 확인하고 다시 저장해 주세요.';
  if (/JWT|expired|not authenticated|session/i.test(m)) return '로그인이 만료됐어요. 새로고침 후 다시 로그인해 주세요.';
  if (/row-level security|permission denied|42501/i.test(m)) return '이 구성원을 수정할 권한이 없어요. 관리자에게 문의해 주세요.';
  if (/duplicate key|23505/i.test(m)) return '이미 같은 정보가 있어요.';
  if (/violates check constraint|23514/i.test(m)) return '입력한 값 중 형식이 맞지 않는 칸이 있어요. (' + m + ')';
  if (/foreign key|23503/i.test(m)) return '연결한 아버지·어머니·배우자를 찾을 수 없어요. 다시 선택해 주세요.';
  if (/invalid input syntax/i.test(m)) return '숫자 칸에 글자가 들어갔어요. 연도·세(世)를 확인해 주세요.';
  return m ? `오류 내용: ${m}` : '알 수 없는 오류예요. 새로고침 후 다시 시도해 주세요.';
}

// 부모 직접입력 값: 가계도에서 골랐으면 없음. 직접입력 칸에 적고 '입력'을 안 눌렀어도 저장
function parentName(form, k) {
  if (form[`${k}_id`]?.value) return null;
  const saved = form[`${k}_name`]?.value.trim();
  if (saved) return saved;
  const fr = form.querySelector(`.picker[data-name="${k}_id"] .pk-free`);
  const typed = fr ? fr.querySelector('.pk-free-in').value.trim() : '';
  return typed || null;
}

// 사진 업로드 규칙
const PHOTO_EXT = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'heic', 'heif', 'avif'];
const PHOTO_ACCEPT = PHOTO_EXT.map((e) => '.' + e).join(',');
const PHOTO_MAX = 10 * 1024 * 1024;
function checkPhoto(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'gif' || file.type === 'image/gif') return 'GIF 파일은 올릴 수 없어요. JPG나 PNG로 올려 주세요.';
  if (!PHOTO_EXT.includes(ext)) return `지원하지 않는 형식이에요 (.${ext}). JPG, JPEG, PNG 같은 일반 이미지만 올릴 수 있어요.`;
  if (file.size > PHOTO_MAX) return `사진이 ${(file.size / 1024 / 1024).toFixed(1)}MB예요. 10MB 이하로 올려 주세요.`;
  return null;
}

const MD_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
function normMD(s) {
  s = (s || '').trim().replace(/[./\s]/g, '-');
  if (!s) return null;
  const m = s.match(/^(\d{1,2})-?(\d{1,2})$/) || s.match(/^(\d{2})(\d{2})$/);
  if (!m) return 'x';
  const out = `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return MD_RE.test(out) ? out : 'x';
}

async function savePerson(form, p, opts = {}) {
  const msg = form.querySelector('#formMsg');
  msg.classList.remove('err');
  const fail = (t, el) => { showSaveError(form, t, el); };
  const val = (n) => form[n].value.trim() || null;
  const num = (n) => (form[n].value ? parseInt(form[n].value, 10) : null);

  if (!val('name')) return fail('이름을 입력해 주세요.', form.name);
  if (!form.querySelector('input[name=gender]:checked')) return fail('성별을 선택해 주세요. 호칭 계산에 꼭 필요해요.', form.querySelector('input[name=gender]'));
  const birth_md = normMD(form.birth_md.value);
  if (birth_md === 'x') return fail('출생월일은 MM-DD 형식으로 입력해 주세요. 예: 03-15', form.birth_md);
  const deceased = form.is_deceased.checked;
  const death_md = deceased ? normMD(form.death_md.value) : null;
  if (death_md === 'x') return fail('기일은 MM-DD 형식으로 입력해 주세요.', form.death_md);
  const marriage_md = normMD(form.marriage_md.value);
  if (marriage_md === 'x') return fail('결혼기념일은 MM-DD 형식으로 입력해 주세요.', form.marriage_md);

  const vis = {};
  for (const k of Object.keys(DEFAULT_VIS)) {
    const el = form[`vis_${k}`];
    vis[k] = el?.tagName === 'SELECT' ? el.value : !!el?.checked;
  }

  const row = {
    name: val('name'),
    name_hanja: val('name_hanja'),
    generation: num('generation'),
    gender: form.querySelector('[name=gender]:checked')?.value || null,
    birth_year: num('birth_year'),
    birth_md,
    birth_lunar: form.birth_lunar.checked,
    birth_time: birth_md && form.birth_time.value ? form.birth_time.value.slice(0, 5) : null,
    sort_order: Number(form.sort_order?.value) || 0,
    is_deceased: deceased,
    death_year: deceased ? num('death_year') : null,
    death_md,
    death_place: deceased ? val('death_place') : null,
    death_lunar: deceased && form.death_lunar.checked,
    father_id: form.father_id.value || null,
    mother_id: form.mother_id.value || null,
    father_name: parentName(form, 'father'),
    mother_name: parentName(form, 'mother'),
    spouse_id: form.spouse_id.value || null,
    marriage_year: num('marriage_year'),
    marriage_md,
    phone: val('phone'), region: val('region'), email: val('email'), kakao_id: val('kakao_id'),
    bio: val('bio'),
    vis,
  };
  // 볼 수 없는 연락처는 보내지 않음 (기존 값·공개 범위 유지)
  for (const [f, k] of [['phone', 'phone'], ['email', 'email'], ['kakao_id', 'kakao']]) {
    if (contactLocked(p, k)) { delete row[f]; row.vis[k] = contactLevel(p.vis, k); }
  }
  if (row.generation != null && (row.generation < 1 || row.generation > 99)) return fail('세(世)는 1~99 사이 숫자로 입력해 주세요.', form.generation);
  if (row.birth_year && row.death_year && row.death_year < row.birth_year) return fail('사망연도가 출생연도보다 빨라요.', form.death_year);
  const photoFile = form.photo.files[0];
  const photoErr = photoFile && checkPhoto(photoFile);
  if (photoErr) return fail(photoErr, form.photo);

  msg.textContent = '저장 중…';
  const q = p ? sb.from('persons').update(row).eq('id', p.id).select('id, photo_path') : sb.from('persons').insert(row).select('id, photo_path');
  const { data, error } = await q;
  if (error) return fail(friendlyError(error));
  if (!data?.length) return fail('이 구성원을 수정할 권한이 없어요.');
  const id = data[0].id;
  const oldPath = data[0].photo_path;

  // 사진 처리
  const file = form.photo.files[0];
  try {
    if (file) {
      msg.textContent = '사진 올리는 중…';
      const blob = await resizeImage(file, 1200, 0.82, 340).catch(() => {
        throw new Error('이 기기 브라우저에서 사진을 읽지 못했어요. HEIC 사진이면 JPG로 바꿔서 올려 주세요.');
      });
      const path = `${id}/${Date.now()}.jpg`;
      const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      await sb.from('persons').update({ photo_path: path }).eq('id', id);
      if (oldPath) await sb.storage.from('photos').remove([oldPath]);
    } else if (form.photo_remove?.checked && oldPath) {
      await sb.from('persons').update({ photo_path: null }).eq('id', id);
      await sb.storage.from('photos').remove([oldPath]);
    }
    // 반장: 체크하면 지정(같은 부모 아래 이전 반장은 자동 교체), 해제하면 삭제
    if (form.is_leader) {
      const saved = state.byId.get(id) || p;
      const pk = form.father_id.value || form.mother_id.value || parentKey(saved);
      const was = isLeader(p);
      if (form.is_leader.checked && pk && !was) {
        const r = await sb.from('leaders').upsert({ parent_id: pk, person_id: id }, { onConflict: 'parent_id' });
        if (r.error) throw new Error('반장 지정 실패: ' + r.error.message);
      } else if (!form.is_leader.checked && was) {
        await sb.from('leaders').delete().eq('parent_id', parentKey(p)).eq('person_id', id);
      }
    }
    // 추가 사진: 삭제 → 업로드
    const del = (form._extras || []).filter((x) => form.querySelector(`[name="ep_del"][value="${x.id}"]`)?.checked);
    if (del.length) {
      await sb.from('person_photos').delete().in('id', del.map((x) => x.id));
      await sb.storage.from('photos').remove(del.map((x) => x.path));
    }
    const extraFiles = [...(form.photo_extra?.files || [])].slice(0, form._epLeft ? form._epLeft() : EXTRA_MAX);
    for (const [i, f] of extraFiles.entries()) {
      msg.textContent = `추가 사진 올리는 중… (${i + 1}/${extraFiles.length})`;
      const blob = await resizeImage(f, 1920, 0.8, 680).catch(() => {
        throw new Error('사진을 읽지 못했어요. HEIC 사진이면 JPG로 바꿔서 올려 주세요.');
      });
      const path = `${id}/x-${Date.now()}-${i}.jpg`;
      const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      const ins = await sb.from('person_photos').insert({ person_id: id, path, sort_order: Date.now() % 1e9 });
      if (ins.error) { await sb.storage.from('photos').remove([path]); throw ins.error; }
    }
  } catch (err) {
    toast('정보는 저장됐지만 사진 처리에 실패했어요: ' + err.message, true);
  }

  toast('저장했어요');
  await refresh();
  if (opts.afterSave) { closeModal(); return opts.afterSave(id); }
  if (!p) {
    toast('기본 정보를 저장했어요. 이제 가족 관계를 선택해 주세요.');
    return openEdit(state.byId.get(id), {}, { focusRel: true });
  }
  openDetail(id);
}

async function refresh() {
  await loadPersons();
  drawTree();
}

// ---------- 계배 연결 (23세 남성만, 관리자) ----------
function editSecond(h) {
  const linked = state.secondWives?.get(h.id) || [];
  const cands = state.persons
    .filter((x) => x.id !== h.id && x.gender !== 'M' && !x.spouse_id && !state.secondOf?.has(x.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const body = openModal(`
    <form id="secForm">
      <h2>${esc(h.name)} 계배 연결</h2>
      <p class="muted small">두 번째 부인을 연결해요. 23세에서만 쓸 수 있고, 다른 구성원에는 영향이 없어요.
        먼저 <strong>구성원 추가</strong>로 그분을 등록(배우자·부모 칸은 비워 두기)한 뒤 여기서 골라 주세요.</p>
      ${linked.length ? `<ul class="simple-list">${linked.map((w) => `<li>${esc(w.name)}
        <button type="button" class="linkish sm" data-unlink="${esc(w.id)}">연결 해제</button></li>`).join('')}</ul>` : ''}
      <label>연결할 분 <select name="wife" required>
        <option value="">선택</option>
        ${cands.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.birth_year ? ` (${x.birth_year})` : ''}</option>`).join('')}
      </select></label>
      <p class="msg" role="alert" id="secMsg"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>닫기</button><button type="submit" class="btn primary">연결</button></div>
    </form>`);
  const done = async () => { await loadPersons(); closeModal(); drawTree(); openDetail(h.id); };
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelectorAll('[data-unlink]').forEach((b) => (b.onclick = async () => {
    if (!confirmBox('계배 연결을 해제할까요?')) return;
    const { error } = await sb.from('second_spouses').delete().eq('person_id', b.dataset.unlink);
    if (error) return toast(error.message, true);
    done();
  }));
  body.querySelector('#secForm').onsubmit = async (e) => {
    e.preventDefault();
    const wife = e.target.wife.value;
    if (!wife) return;
    const { error } = await sb.from('second_spouses').insert({ person_id: wife, husband_id: h.id });
    if (error) { body.querySelector('#secMsg').textContent = error.message; return; }
    toast('계배로 연결했어요');
    done();
  };
}
