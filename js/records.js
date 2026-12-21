// 열두 모임 기록: 와비 글, 로고 의미, 2014년 시제 협의 + 관리자가 쌓는 모임 기록
import { sb, $, esc, nl2br, isAdmin, toast, openModal, closeModal, confirmBox, fmtDate, openLightbox, resizeImage, uid } from './core.js';
import { logoSvg } from './styleguide.js';

const ROLES = [['고문', '송영집'], ['회장', '송주현'], ['재정', '송수현'], ['총무', '송신현']];
const AGREED = [
  ['회비 전달', '회비는 매년 초에 송수현 형님께 전달하는 것으로 합니다.', '송수현'],
  ['회비 금액', '26대 12명의 형제분 기준으로 하여 30만원씩', ''],
  ['회비 총액', '300,000 × 12 = 3,600,000원', ''],
  ['벌초 횟수', '기본적으로 4회를 실시합니다.', ''],
  ['벌초 기준', '25대 4형제분의 후손들을 기준으로 하여 실시합니다.', ''],
  ['벌초 계획', '구체적인 계획은 매년 초에 정리하여 전달합니다.', ''],
  ['벌초 비용', '1회에 50만원. 후손들이 직접 벌초를 하면 벌초비용을 제공합니다.', ''],
  ['벌초 대행', '후손들이 상황이 어려워 벌초를 진행하지 못하게 되면, 송덕현 동생이 대행업체를 선정하여 진행합니다.', '송덕현'],
  ['추석 시제 음식 준비', '추석 시제와 관련한 음식 준비', '송주현'],
  ['비용 관리', '전반적인 비용관리', '송수현'],
  ['추석 시제 진행', '추석 시제 진행 (마이크)', '송신현'],
  ['26대 연락', '진행과 관련하여 26대에게 편지 연락', '송신현'],
  ['27대 연락', '진행과 관련하여 27대에게 연락은 밴드로 함', ''],
];

export async function renderRecords(view) {
  const { data: all, error } = await sb.from('records').select('*').order('held_on', { ascending: false });
  const data = (all || []).filter((r) => r.title !== GRAVE_KEY);
  const graveRow = (all || []).find((r) => r.title === GRAVE_KEY);
  const admin = isAdmin();
  const list = (data || []).map((r) => `
    <li class="rec-item">
      <div class="rec-head">
        <time datetime="${esc(r.held_on)}">${esc(fmtDate(r.held_on))}</time>
        <h4>${esc(r.title)}</h4>
        ${admin ? `<span class="rec-btns"><button type="button" class="btn sm" data-edit="${esc(r.id)}">수정</button><button type="button" class="btn sm danger" data-del="${esc(r.id)}">삭제</button></span>` : ''}
      </div>
      ${r.body ? `<p>${nl2br(r.body)}</p>` : ''}
    </li>`).join('');

  view.innerHTML = `
    <div class="page-head"><h2>열두 모임 기록</h2></div>
    <p class="lead">26세 열두 형제가 선영을 한곳에 모시며 시작된 열두 모임의 기록이에요.</p>

    <section class="panel">
      <div class="sec-head"><h3>모임 기록</h3>${admin ? '<button type="button" class="btn primary sm" id="recAdd">기록 추가</button>' : ''}</div>
      ${error ? `<p class="msg">기록을 불러오지 못했어요. ${esc(error.message)}</p>`
        : list ? `<ol class="rec-list">${list}</ol>`
        : `<p class="muted">아직 기록이 없어요.${admin ? ' 시제·벌초·모임이 끝나면 <b>기록 추가</b>로 남겨 주세요.' : ''}</p>`}
    </section>

    <section class="panel rec-wabi">
      <h3>열두 모임 와비(臥碑)</h3>
      <blockquote>
        <p>여산송 시조 유익 할아버지의 후손으로 우리 제26세 열두형제(사촌간)는 제23세, 제24세, 제25세의 선영을 이곳에 모시게 되었다.</p>
        <p>우리 열두형제도 이곳에 함께 할 것이다.</p>
        <p>후손에 바라는 마음은 여산송가의 후손임을 긍지로 알고 부모님께 효도하고 형제간 우애하고 나라발전에 꼭 필요한 사람으로 살아 주었으면 하는 바람이다.</p>
        <footer>서기 2002년 9월 8일</footer>
      </blockquote>
    </section>

    <section class="panel">
      <h3>브랜딩 로고</h3>
      <div class="rec-logo">
        ${logoSvg({ variant: 'light', size: 56 })}
        <p>가족 모임을 설립해 주신 26대 열두 아버지를 기리는 의미로, 꽃부리 영(榮) 상단의 불 화(火) 자와 12로 불같으신 열두 아버지의 열정과 사랑을 형상화했어요.</p>
      </div>
    </section>

    <section class="panel">
      <h3>2014년 8월 30일 시제를 마치고 · 모임 협의 내용</h3>
      <h4>배경</h4>
      <p>지난 기간 26대 12형제분들이 조상님들을 한 장소에 모이게 하시고, 추석 명절 즈음해서는 벌초하고 시제를 하는 좋은 풍습을 만들었습니다.</p>
      <p>이제 26대 12형제분들이 나이가 들어, 이 좋은 풍습을 27대에 넘겨주기로 결정하고 2015년부터는 저희 27대손들이 진행을 하게 되었습니다.</p>
      <p>이와 관련하여 8월 30일 모임에서 간략하게 협의한 내용을 정리합니다.</p>
      <h4>운영</h4>
      <div class="table-wrap"><table class="rec-table">
        <thead><tr><th scope="col">역할</th><th scope="col">담당</th></tr></thead>
        <tbody>${ROLES.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join('')}</tbody>
      </table></div>
      <h4>협의 내용</h4>
      <div class="table-wrap"><table class="rec-table">
        <thead><tr><th scope="col">항목</th><th scope="col">내용</th><th scope="col">담당</th></tr></thead>
        <tbody>${AGREED.map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="panel" id="graveRec" ${admin ? '' : 'hidden'}>
      <div class="sec-head"><h3>가족묘지 조성 기록</h3>${admin ? '<label class="btn sm">사진 올리기<input type="file" id="graveUp" accept="image/*" multiple hidden></label>' : ''}</div>
      ${admin ? '<p class="muted small">사진을 한 번에 여러 장 고르면 파일명 순서대로 놓여요. 다시 올리면 기존 사진을 바꿔요.</p>' : ''}
      <p class="msg" id="graveMsg" role="status" aria-live="polite"></p>
      <div class="rec-photos" id="graveRecPhotos"></div>
    </section>`;
  loadGravePhotos(graveRow);
  if (admin) $('#graveUp').onchange = (e) => uploadGrave(view, [...e.target.files], graveRow);

  if (!admin) return;
  $('#recAdd').onclick = () => editRecord(view);
  view.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editRecord(view, data.find((r) => r.id === b.dataset.edit))));
  view.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox('이 기록을 삭제할까요?'))) return;
    const { error: e } = await sb.from('records').delete().eq('id', b.dataset.del);
    if (e) return toast('삭제하지 못했어요. ' + e.message, true);
    toast('삭제했어요.');
    renderRecords(view);
  }));
}

function editRecord(view, r = null) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const body = openModal(`
    <h2>${r ? '기록 수정' : '기록 추가'}</h2>
    <form id="recForm">
      <label>날짜 <input type="date" name="held_on" required value="${esc(r?.held_on || today)}"></label>
      <label>제목 <input type="text" name="title" required maxlength="100" placeholder="예: 2026년 추석 시제" value="${esc(r?.title || '')}"></label>
      <label>내용 <span class="muted small">(5000자까지)</span>
        <textarea name="body" rows="8" maxlength="5000" placeholder="참석자, 결정한 일, 회비·비용 등">${esc(r?.body || '')}</textarea></label>
      <p class="msg" id="recMsg" role="status" aria-live="polite"></p>
      <div class="actions">
        <button type="button" class="btn" id="recCancel">취소</button>
        <button type="submit" class="btn primary">저장</button>
      </div>
    </form>`);
  body.querySelector('#recCancel').onclick = () => closeModal();
  body.querySelector('#recForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const row = { held_on: f.held_on.value, title: f.title.value.trim(), body: f.body.value.trim() || null };
    if (!row.title) { body.querySelector('#recMsg').textContent = '제목을 적어 주세요.'; return f.title.focus(); }
    const { error } = r ? await sb.from('records').update(row).eq('id', r.id) : await sb.from('records').insert(row);
    if (error) { body.querySelector('#recMsg').textContent = '저장하지 못했어요. ' + error.message; return; }
    closeModal();
    toast('저장했어요.');
    renderRecords(view);
  };
}

// 가족묘지 조성 기록 사진: 비공개 저장소(board/<올린 관리자>/records)에 두고, 경로 목록은 records 표의 한 행에 보관
const GRAVE_KEY = '__가족묘지_조성_기록_사진__';
const pathsOf = (row) => { try { return JSON.parse(row?.body || '[]'); } catch { return []; } };

async function loadGravePhotos(row) {
  const paths = pathsOf(row);
  if (!paths.length) return;
  const { data } = await sb.storage.from('board').createSignedUrls(paths, 3600);
  const ok = (data || []).filter((d) => d.signedUrl);
  const box = $('#graveRecPhotos');
  if (!ok.length || !box) return;
  box.innerHTML = ok.map((d, i) => `<button type="button" class="rec-photo" data-src="${esc(d.signedUrl)}" aria-label="가족묘지 조성 기록 ${i + 1} 크게 보기"><img src="${esc(d.signedUrl)}" alt="가족묘지 조성 기록 ${i + 1}" loading="lazy"></button>`).join('');
  box.querySelectorAll('.rec-photo').forEach((b, i) => (b.onclick = () => openLightbox(b.dataset.src, `가족묘지 조성 기록 ${i + 1}`)));
  $('#graveRec').hidden = false;
}

async function uploadGrave(view, files, row) {
  if (!files.length) return;
  const msg = $('#graveMsg');
  files.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  const old = pathsOf(row);
  if (old.length && !confirmBox(`기존 사진 ${old.length}장을 새로 고른 ${files.length}장으로 바꿀까요?`)) return;
  const me = uid();
  const stamp = Date.now();
  const paths = [];
  try {
    for (let i = 0; i < files.length; i++) {
      msg.textContent = `올리는 중… ${i + 1} / ${files.length}`;
      const blob = await resizeImage(files[i], 1800, 0.85, 700);
      const path = `${me}/records/grave-${stamp}-${String(i + 1).padStart(3, '0')}.jpg`;
      const { error } = await sb.storage.from('board').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      paths.push(path);
    }
    const body = JSON.stringify(paths);
    const { error } = row
      ? await sb.from('records').update({ body }).eq('id', row.id)
      : await sb.from('records').insert({ held_on: '2004-11-01', title: GRAVE_KEY, body });
    if (error) throw error;
    if (old.length) await sb.storage.from('board').remove(old);
    toast(`사진 ${paths.length}장을 올렸어요.`);
    renderRecords(view);
  } catch (err) {
    if (paths.length) await sb.storage.from('board').remove(paths);
    msg.textContent = '올리지 못했어요. ' + (err.message || err);
  }
}
