// 관리 > 디자인 시스템 — 열두 모임 DS 기준 문서 (ds.css 값을 화면에서 읽어 보여 줌)
import { esc } from './core.js';

const VERSION = 'v0.4 · 2026-12-18 · 로고 BB1';

const PALETTES = [
  ['rose', '로즈 (키 컬러)', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['gold', '금빛 (보조 · 선조 · 기념)', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['plum', '자두빛 회색 (글자 · 바탕 · 선)', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['green', '초록 (완료 · 성공)', [100, 300, 700, 900]],
  ['yellow', '노랑 (주의)', [100, 300, 700, 900]],
  ['red', '빨강 (오류 · 삭제)', [100, 300, 700, 900]],
  ['blue', '파랑 (안내)', [100, 300, 700, 900]],
];

const ROLES = [
  ['글자', [
    ['fg-neutral', '본문, 제목'],
    ['fg-muted', '설명 글'],
    ['fg-subtle', '날짜, 보조 정보'],
    ['fg-placeholder', '입력칸 안내 글'],
    ['fg-disabled', '쓸 수 없는 상태'],
    ['fg-brand', '링크, 강조 글자'],
    ['fg-brand-contrast', '연한 로즈 바탕 위 글자'],
    ['fg-accent', '금빛 표시 (선조, 기념일)'],
    ['fg-positive', '완료'],
    ['fg-warning', '주의'],
    ['fg-critical', '오류, 삭제'],
    ['fg-informative', '안내'],
  ]],
  ['바탕', [
    ['bg-layer-basement', '화면 바탕'],
    ['bg-layer-default', '카드, 패널'],
    ['bg-neutral-weak', '회색 버튼, 배지'],
    ['bg-neutral-solid', '선택된 칩'],
    ['bg-brand-key', '키 컬러 — 로고, 장식에만'],
    ['bg-brand-solid', '주요 버튼'],
    ['bg-brand-solid-pressed', '주요 버튼 누름'],
    ['bg-brand-weak', '연한 강조 바탕'],
    ['bg-accent-weak', '금빛 연한 바탕'],
    ['bg-critical-solid', '삭제 버튼'],
    ['bg-informative-weak', '안내 상자'],
  ]],
  ['선', [
    ['stroke-subtle', '목록 구분선'],
    ['stroke-weak', '카드 테두리'],
    ['stroke-field', '입력칸 테두리'],
    ['stroke-brand', '선택 테두리'],
    ['stroke-critical', '오류 입력칸'],
    ['stroke-focus', '키보드 초점'],
  ]],
];

const TYPE = [
  ['t12', '큰 숫자, 첫 화면', 'bold', '49명'],
  ['t9', '화면 제목', 'bold', '가계도'],
  ['t7', '섹션 제목', 'bold', '지신공파 유래'],
  ['t6', '카드 제목, 인물 이름', 'bold', '송승현'],
  ['t5', '본문 기본', 'regular', '가족 모두가 함께 보는 우리 집안 이야기예요.'],
  ['t4', '표, 작은 버튼', 'regular', '25세 · 1975년생 · 서울'],
  ['t3', '보조 정보 (최소 크기)', 'regular', '2026.12.18 수정'],
  ['t2', '사진 캡션 전용', 'regular', '1999년 시제'],
];

const SPACE = [
  ['x1', '4', '아이콘과 글자'], ['x1_5', '6', '글줄 사이'], ['x2', '8', '칩 사이'], ['x3', '12', '부품 기본 간격'],
  ['x4', '16', '휴대폰 화면 좌우 여백, 카드 안쪽'], ['x5', '20', '패널 안쪽 위아래'], ['x6', '24', 'PC 화면 좌우 여백'],
  ['x8', '32', '섹션 사이'], ['x12', '48', '큰 구역 사이'], ['x14', '56', '화면 맨 아래'],
];

const RADIUS = [['r1', '4px', '작은 표시'], ['r2', '8px', '입력칸, 작은 버튼'], ['r3', '12px', '버튼, 카드'], ['r4', '16px', '패널, 모달'], ['r-full', '끝까지', '칩, 배지, 사진']];
const SHADOW = [['s1', '카드를 살짝 띄울 때'], ['s2', '떠 있는 메뉴, 미니맵'], ['s3', '모달, 토스트']];

const MIGRATE = [
  ['--bg', 'bg-layer-basement'], ['--surface', 'bg-layer-default'], ['--ink', 'fg-neutral'], ['--sub', 'fg-muted'],
  ['--muted', 'fg-subtle'], ['--line', 'stroke-weak'], ['--line-strong', 'stroke-field'], ['--primary', 'bg-brand-key / bg-brand-solid'],
  ['--primary-700', 'fg-brand · bg-brand-solid-pressed'], ['--primary-soft', 'bg-brand-weak'], ['--danger', 'fg-critical'],
  ['--ok', 'fg-positive'], ['--focus', 'stroke-focus'], ['--radius', 'r3'], ['--radius-lg', 'r4'],
];

const SECTIONS = [['principle', '원칙'], ['logo', '로고'], ['color', '색'], ['role', '역할 색'], ['type', '글자'], ['space', '간격'], ['radius', '모서리·그림자'], ['comp', '부품'], ['voice', '문구'], ['a11y', '접근성'], ['migrate', '옮기기'], ['source', '출처']];

// ---------- 대비 계산 ----------
function hex(v) {
  v = v.trim();
  if (v.startsWith('#')) return v.length === 4 ? '#' + [...v.slice(1)].map((c) => c + c).join('') : v.slice(0, 7);
  const m = v.match(/\d+(\.\d+)?/g); if (!m) return '#000000';
  return '#' + m.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('');
}
function lum(h) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
}
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }


// ---------- 로고 (BB1 · 큰 세모 + 작은 세모 불꽃, 2026-12-18 확정) ----------
// 위: 불꽃 둘(火火, 榮) — 키 큰 세모와 작은 세모가 얇은 틈과 밑 작은 홈으로 나뉨, 아래: 十(+) · 二(=) — 열두 아버지
// 색: [큰 세모 왼쪽, 작은 세모 왼쪽, 큰 세모 오른쪽, 작은 세모 오른쪽, 十] 각각 [아래색, 위색] 그라데이션
const LOGO = {
  dark:  { f: [['#9a185d', '#f265a4'], ['#f265a4', '#ffc0da'], ['#be2774', '#ff93bf'], ['#ff93bf', '#ffdfed']], p: ['#f265a4', '#ffc0da'], e: '#ffffff' },
  light: { f: [['#9a185d', '#f265a4'], ['#f265a4', '#ffc0da'], ['#be2774', '#ff93bf'], ['#ff93bf', '#ffdfed']], p: ['#f265a4', '#de2682'], e: '#2f292e' },
  white: { f: [['#ffffff', '#ffffff'], ['#ffffff', '#ffffff'], ['#ffffff', '#ffffff'], ['#ffffff', '#ffffff']], p: ['#ffffff', '#ffffff'], e: '#ffffff' },
  ink:   { f: [['#2f292e', '#2f292e'], ['#2f292e', '#2f292e'], ['#2f292e', '#2f292e'], ['#2f292e', '#2f292e']], p: ['#2f292e', '#2f292e'], e: '#2f292e' },
  wrong: { f: [['#12306e', '#2459c4'], ['#2459c4', '#a6c4f5'], ['#12306e', '#2459c4'], ['#2459c4', '#a6c4f5']], p: ['#2459c4', '#a6c4f5'], e: '#2f292e' },
};
const FLAMES = ['M7.7 3 L8.58 13 L8 14.4 H2.7 Z', 'M9.9 7 L14.3 14.4 H10.4 L9.75 13 Z', 'M22.7 3 L23.58 13 L23 14.4 H17.7 Z', 'M24.9 7 L29.3 14.4 H25.4 L24.75 13 Z'];
let logoSeq = 0;
export function logoSvg({ variant = 'light', size = 64, label = '' } = {}) {
  const c = LOGO[variant];
  const id = `sgL${++logoSeq}`;
  const lg = (i, [a, b], x2, y2, y1 = 1) => `<linearGradient id="${id}-${i}" x1="0" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const defs = c.f.map((g, i) => lg(i, g, i % 2 ? 0 : 1, 0)).join('') + lg('p', c.p, 1, 1, 0);
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
    <defs>${defs}</defs>
    ${FLAMES.map((d, i) => `<path d="${d}" fill="url(#${id}-${i})" stroke="url(#${id}-${i})" stroke-width="0.7" stroke-linejoin="round"/>`).join('')}
    <path d="M8.5 18.2V29.2M3 23.7H14" stroke="url(#${id}-p)" stroke-width="4" stroke-linecap="round"/>
    <path d="M18.5 19.4H28.5M18.5 28H28.5" stroke="${c.e}" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
function lockup(variant, textColor) {
  return `<span class="sg-lockup" style="color:${textColor}">${logoSvg({ variant, size: 32 })}<b>송가네 열두 모임</b></span>`;
}

export function renderStyleguide(body) {
  const cs = getComputedStyle(document.documentElement);
  const v = (name) => cs.getPropertyValue('--ds-' + name).trim();
  const vx = (name) => hex(v(name) || '#000');

  const swatch = (fam, step) => {
    const h = vx(`${fam}-${step}`);
    const w = ratio(h, '#ffffff'), k = ratio(h, '#000000');
    const wf = Math.floor(w * 10) / 10;
    const onW = w >= 4.5 ? 'AA' : w >= 3 ? '3:1' : '';
    const text = w >= k ? '#fff' : '#000';
    return `<li class="sg-sw" style="background:${h};color:${text}">
      <b>${step}</b><span>${h}</span>
      <em title="흰 바탕 위 글자로 썼을 때 대비">${onW ? `흰 바탕 ${wf.toFixed(1)} ${onW}` : ''}</em>
    </li>`;
  };

  body.innerHTML = `
  <div class="sg ds">
    <header class="sg-head">
      <p class="sg-ver">${VERSION}</p>
      <h3>열두 모임 디자인 시스템</h3>
      <p>송가네 열두 모임의 화면 기준이에요. 당근 SEED의 체계를 뼈대로, A안 로즈·금빛 색과 어르신도 읽기 쉬운 기준을 더했어요.
      값은 <code>ds.css</code> 한 파일에 있고, 이 페이지는 그 파일을 그대로 읽어서 보여 줘요.</p>
      <nav class="sg-toc" aria-label="디자인 시스템 목차">
        ${SECTIONS.map(([id, l]) => `<a href="#sg-${id}" data-sg="${id}">${l}</a>`).join('')}
      </nav>
    </header>

    <section id="sg-principle" class="sg-sec">
      <h4>1. 원칙</h4>
      <ol class="sg-principles">
        <li><b>누구나 읽기 쉽게</b><span>본문은 16px, 대비는 4.5:1 이상. 여든 넘은 어른도 휴대폰으로 읽을 수 있어야 해요.</span></li>
        <li><b>한 화면에 한 가지</b><span>화면마다 가장 중요한 일 하나를 정하고, 주요 버튼은 하나만 둬요.</span></li>
        <li><b>가족다운 따뜻함</b><span>로즈는 마음을, 금빛은 선조와 기념을 뜻해요. 장식은 줄이고 사람과 사진을 앞에 둬요.</span></li>
        <li><b>정해진 값만 쓰기</b><span>색·글자·간격은 아래 토큰만 써요. 새 값이 필요하면 먼저 이 문서에 더해요.</span></li>
      </ol>
      <div class="sg-layers" aria-label="토큰 3계층">
        <div><b>팔레트</b><span>--ds-rose-600</span><small>색의 실제 값</small></div>
        <i aria-hidden="true">→</i>
        <div><b>역할</b><span>--ds-bg-brand-solid</span><small>어디에 쓰는지</small></div>
        <i aria-hidden="true">→</i>
        <div><b>부품</b><span>.ds-btn--brand</span><small>화면에 놓는 조각</small></div>
      </div>
      <p class="ds-help">화면 코드는 역할 토큰과 부품만 써요. 팔레트 값을 화면 코드에 바로 쓰지 않아요.</p>
    </section>


    <section id="sg-logo" class="sg-sec">
      <h4>2. 로고</h4>
      <p class="ds-help">위의 불꽃 둘(火火)은 榮(영) 자를, 아래 十(+) · 二(=)는 26세 영(榮)자 돌림 열두 아버지를 뜻해요. 불꽃마다 키 큰 세모와 작은 세모가 얇은 틈으로 나뉘고, 밑에는 작은 삼각형 홈이 있어요.</p>
      <div class="table-wrap"><table class="sg-table">
        <thead><tr><th scope="col">부분</th><th scope="col">어두운 바탕</th><th scope="col">밝은 바탕</th></tr></thead>
        <tbody>
          <tr><td>왼쪽 불꽃 큰 세모 / 작은 세모</td><td colspan="2">rose-700 → rose-400 / rose-400 → rose-200 (아래에서 위로 밝아짐)</td></tr>
          <tr><td>오른쪽 불꽃 큰 세모 / 작은 세모</td><td colspan="2">rose-600 → rose-300 / rose-300 → rose-100</td></tr>
          <tr><td>十 (+)</td><td>rose-400 → rose-200</td><td>rose-400 → rose-500</td></tr>
          <tr><td>二 (=)</td><td>흰색</td><td>plum-900 #2f292e</td></tr>
        </tbody></table></div>

      <h5>기본형</h5>
      <ul class="sg-logos">
        <li class="on-dark">${logoSvg({ variant: 'dark', label: '송가네 열두 모임 로고, 어두운 바탕용' })}<span>어두운 바탕 · 헤더</span></li>
        <li class="on-light">${logoSvg({ variant: 'light', label: '송가네 열두 모임 로고, 밝은 바탕용' })}<span>밝은 바탕 · 파비콘</span></li>
        <li class="on-brand">${logoSvg({ variant: 'white', label: '송가네 열두 모임 로고, 흰색 한 색' })}<span>한 색 (흰색)</span></li>
        <li class="on-light">${logoSvg({ variant: 'ink', label: '송가네 열두 모임 로고, 먹색 한 색' })}<span>한 색 (먹색) · 인쇄</span></li>
      </ul>

      <h5>로고 + 이름</h5>
      <ul class="sg-logos sg-logos--wide">
        <li class="on-dark">${lockup('dark', '#ffffff')}<span>헤더 (지금 사이트)</span></li>
        <li class="on-light">${lockup('light', 'var(--ds-plum-900)')}<span>밝은 바탕</span></li>
      </ul>
      <p class="ds-help">이름은 로고 오른쪽에 두고, 로고와 이름 사이는 x2(8px)~x3(12px)을 띄워요. 글자는 Noto Sans KR 굵기 500~700이에요.</p>

      <h5>크기 · 여백</h5>
      <div class="sg-logo-rules">
        <div class="sg-clear">${logoSvg({ variant: 'light', size: 80 })}</div>
        <ul class="sg-check">
          <li>여백: 로고 높이의 1/4 이상을 사방으로 비워요. (32px 로고면 8px)</li>
          <li>가장 작게: 로고만 16px(파비콘), 로고 + 이름은 로고 24px. 16px에서는 세모 사이 틈이 거의 안 보여도 괜찮아요.</li>
          <li>사이트 헤더: 로고 30px, 이름 t7(20px)</li>
          <li>공유 이미지(og.png): 1200×630, 가운데 정렬</li>
        </ul>
      </div>

      <h5>하지 않기</h5>
      <ul class="sg-logos sg-logos--dont">
        <li class="on-light"><span class="sg-dont-art" style="transform:scaleX(1.5)">${logoSvg({ variant: 'light', size: 48 })}</span><span>늘리거나 줄여 비율 바꾸기</span></li>
        <li class="on-light">${logoSvg({ variant: 'wrong', size: 48 })}<span>다른 색으로 바꾸기</span></li>
        <li class="on-light"><span class="sg-dont-art" style="transform:rotate(-15deg)">${logoSvg({ variant: 'light', size: 48 })}</span><span>돌리기</span></li>
        <li class="on-mid">${logoSvg({ variant: 'dark', size: 48 })}<span>대비가 낮은 바탕에 쓰기</span></li>
      </ul>
      <p class="ds-help">로고 원본은 <code>index.html</code> 헤더 SVG와 파비콘, <code>og.png</code>에 있어요. 바꿀 때는 세 곳을 같이 바꿔요.</p>
    </section>

    <section id="sg-color" class="sg-sec">
      <h4>3. 색 팔레트</h4>
      <p class="ds-help">칸 아래 숫자는 흰 바탕 위에 그 색으로 글자를 썼을 때의 대비예요. AA는 본문 글자, 3:1은 큰 글자·선·아이콘에 쓸 수 있어요.</p>
      ${PALETTES.map(([fam, label, steps]) => `
        <h5>${label}</h5>
        <ul class="sg-swatches${steps.length < 10 ? ' few' : ''}">${steps.map((s) => swatch(fam, s)).join('')}</ul>`).join('')}
      <div class="ds-callout ds-callout--brand"><span aria-hidden="true">●</span><span><strong>키 컬러 #de2682는 장식용이에요.</strong> 흰 글자를 올리면 대비가 4.46:1로 기준에 조금 모자라서, 글자가 올라가는 버튼은 rose-600을 써요.</span></div>
    </section>

    <section id="sg-role" class="sg-sec">
      <h4>4. 역할 색</h4>
      ${ROLES.map(([g, list]) => `
        <h5>${g}</h5>
        <div class="table-wrap"><table class="sg-table">
          <thead><tr><th scope="col">토큰</th><th scope="col">값</th><th scope="col">쓰는 곳</th></tr></thead>
          <tbody>${list.map(([t, use]) => {
            const h = vx(t);
            return `<tr><td><code>--ds-${t}</code></td><td><span class="sg-dot" style="background:${h}"></span>${h}</td><td>${esc(use)}</td></tr>`;
          }).join('')}</tbody></table></div>`).join('')}
    </section>

    <section id="sg-type" class="sg-sec">
      <h4>5. 글자</h4>
      <p class="ds-help">글꼴은 Noto Sans KR. 굵기는 400 · 500 · 700 세 가지만 써요. 크기는 rem이라 휴대폰 글자 크기 설정을 따라가요.</p>
      <ul class="sg-type">
        ${TYPE.map(([t, use, w, sample]) => `<li>
          <div class="sg-type-meta"><code>${t}</code><span>${parseFloat(v(t)) * 16}px / ${parseFloat(v(t + '-lh')) * 16}px</span><span>${use}</span></div>
          <p style="font-size:var(--ds-${t});line-height:var(--ds-${t}-lh);font-weight:var(--ds-weight-${w})">${sample}</p>
        </li>`).join('')}
      </ul>
      <div class="ds-callout ds-callout--info"><span aria-hidden="true">i</span><span><strong>SEED와 다른 점:</strong> 어르신 기준으로 본문을 16px(t5)로 두고, 13px(t3)보다 작은 글자는 사진 캡션에만 써요.</span></div>
    </section>

    <section id="sg-space" class="sg-sec">
      <h4>6. 간격</h4>
      <p class="ds-help">4px 단위예요. 이름의 숫자에 4를 곱하면 픽셀이에요. (x3 = 12px)</p>
      <ul class="sg-space">
        ${SPACE.map(([t, px, use]) => `<li><code>${t}</code><span class="sg-bar" style="width:${px}px"></span><span>${px}px</span><span class="sg-use">${use}</span></li>`).join('')}
      </ul>
    </section>

    <section id="sg-radius" class="sg-sec">
      <h4>7. 모서리 · 그림자</h4>
      <ul class="sg-boxes">
        ${RADIUS.map(([t, px, use]) => `<li><span class="sg-box" style="border-radius:var(--ds-${t})"></span><code>${t}</code><span>${px}</span><small>${use}</small></li>`).join('')}
      </ul>
      <ul class="sg-boxes">
        ${SHADOW.map(([t, use]) => `<li><span class="sg-box sg-box--shadow" style="box-shadow:var(--ds-${t})"></span><code>${t}</code><small>${use}</small></li>`).join('')}
      </ul>
      <p class="ds-help">그림자는 꼭 떠 보여야 하는 것에만 써요. 보통은 테두리(stroke-weak)로 구분해요.</p>
    </section>

    <section id="sg-comp" class="sg-sec">
      <h4>8. 부품</h4>

      <h5>버튼</h5>
      <div class="sg-row">
        <button class="ds-btn ds-btn--brand" type="button">저장하기</button>
        <button class="ds-btn ds-btn--brand-weak" type="button">사진 추가</button>
        <button class="ds-btn ds-btn--neutral" type="button">취소</button>
        <button class="ds-btn ds-btn--outline" type="button">더 보기</button>
        <button class="ds-btn ds-btn--ghost" type="button">닫기</button>
        <button class="ds-btn ds-btn--critical" type="button">삭제</button>
        <button class="ds-btn ds-btn--brand" type="button" disabled>저장하기</button>
      </div>
      <div class="sg-row">
        <button class="ds-btn ds-btn--brand ds-btn--sm" type="button">작게 36</button>
        <button class="ds-btn ds-btn--brand" type="button">보통 44</button>
        <button class="ds-btn ds-btn--brand ds-btn--lg" type="button">크게 52</button>
      </div>
      <p class="ds-help">한 화면에 brand 버튼은 하나만 둬요. 높이 44px이 기본이고, 표 안에서만 36px을 써요.</p>

      <h5>배지 · 칩</h5>
      <div class="sg-row">
        <span class="ds-badge">25세</span>
        <span class="ds-badge ds-badge--brand">나</span>
        <span class="ds-badge ds-badge--accent">파조</span>
        <span class="ds-badge ds-badge--positive">승인됨</span>
        <span class="ds-badge ds-badge--critical">탈퇴</span>
      </div>
      <div class="sg-row" role="group" aria-label="칩 예시">
        <button class="ds-chip" type="button" aria-pressed="true">전체</button>
        <button class="ds-chip" type="button" aria-pressed="false">친가</button>
        <button class="ds-chip" type="button" aria-pressed="false">외가</button>
      </div>

      <h5>입력칸</h5>
      <div class="sg-grid2">
        <div class="ds-field">
          <label for="sgName">이름<span class="ds-req" aria-hidden="true">*</span></label>
          <input id="sgName" class="ds-input" placeholder="예: 송영원" aria-describedby="sgNameHelp">
          <p id="sgNameHelp" class="ds-help">족보에 올린 이름 그대로 적어 주세요.</p>
        </div>
        <div class="ds-field">
          <label for="sgYear">태어난 해</label>
          <input id="sgYear" class="ds-input" value="19755" aria-invalid="true" aria-describedby="sgYearErr">
          <p id="sgYearErr" class="ds-help ds-help--error">네 자리 숫자로 적어 주세요.</p>
        </div>
      </div>

      <h5>카드 · 인물</h5>
      <div class="sg-grid2">
        <div class="ds-card">
          <div class="ds-person">
            <span class="ds-avatar" aria-hidden="true">승</span>
            <div><p class="ds-person-name">송승현</p><p class="ds-person-meta">26세 · 나</p></div>
          </div>
        </div>
        <div class="ds-card ds-card--raised">
          <div class="ds-person">
            <span class="ds-avatar ds-avatar--accent" aria-hidden="true">린</span>
            <div><p class="ds-person-name">송린 <span class="ds-badge ds-badge--accent">파조</span></p><p class="ds-person-meta">6세 · 지신공파</p></div>
          </div>
        </div>
      </div>

      <h5>목록</h5>
      <div class="ds-card">
        <ul class="ds-list">
          <li><span class="ds-avatar" aria-hidden="true">공</span><div><p class="ds-person-name" style="font-size:var(--ds-t5)">2027 시제 안내</p><p class="ds-person-meta">공지 · 12월 18일</p></div></li>
          <li><span class="ds-avatar ds-avatar--accent" aria-hidden="true">설</span><div><p class="ds-person-name" style="font-size:var(--ds-t5)">모임 장소 정하기</p><p class="ds-person-meta">설문 · 8명 참여</p></div></li>
        </ul>
      </div>

      <h5>탭</h5>
      <nav class="ds-tabs" aria-label="탭 예시">
        <a href="#sg-comp" aria-current="page">가계도</a><a href="#sg-comp">호칭표</a><a href="#sg-comp">촌수도</a>
      </nav>

      <h5>알림 상자</h5>
      <div class="sg-stack">
        <div class="ds-callout ds-callout--info"><span aria-hidden="true">i</span><span><strong>안내</strong> 사진은 가족만 볼 수 있어요.</span></div>
        <div class="ds-callout ds-callout--positive"><span aria-hidden="true">✓</span><span><strong>완료</strong> 저장했어요.</span></div>
        <div class="ds-callout ds-callout--warning"><span aria-hidden="true">!</span><span><strong>주의</strong> 탈퇴하면 되돌릴 수 없어요.</span></div>
        <div class="ds-callout ds-callout--critical"><span aria-hidden="true">✕</span><span><strong>오류</strong> 저장하지 못했어요. 다시 해 주세요.</span></div>
      </div>
    </section>

    <section id="sg-voice" class="sg-sec">
      <h4>9. 문구</h4>
      <div class="table-wrap"><table class="sg-table">
        <thead><tr><th scope="col">기준</th><th scope="col">이렇게</th><th scope="col">이렇게 말고</th></tr></thead>
        <tbody>
          <tr><td>‘~해요’로 끝내기</td><td>저장했어요.</td><td>저장되었습니다.</td></tr>
          <tr><td>버튼은 동작으로</td><td>사진 추가</td><td>확인</td></tr>
          <tr><td>오류는 할 일을 함께</td><td>네 자리 숫자로 적어 주세요.</td><td>입력 형식 오류</td></tr>
          <tr><td>쉬운 말 먼저</td><td>할아버지 (조부 祖父)</td><td>조부</td></tr>
          <tr><td>탓하지 않기</td><td>저장하지 못했어요.</td><td>잘못 입력하셨습니다.</td></tr>
        </tbody></table></div>
    </section>

    <section id="sg-a11y" class="sg-sec">
      <h4>10. 접근성 점검</h4>
      <ul class="sg-check">
        <li>본문 글자 대비 4.5:1 이상, 큰 글자·아이콘·입력칸 테두리 3:1 이상</li>
        <li>누르는 곳은 44×44px 이상 (KRDS · WCAG 2.5.5)</li>
        <li>키보드 초점은 2px 로즈 테두리로 항상 보이게</li>
        <li>색만으로 뜻을 전하지 않기 — 글자나 아이콘을 함께</li>
        <li>입력칸마다 label 연결, 오류 문구는 aria-describedby로 연결</li>
        <li>휴대폰 글자 크기를 200%로 키워도 내용이 잘리지 않게 (rem 사용)</li>
        <li>움직임은 0.3초 이하, ‘동작 줄이기’ 설정이면 끄기</li>
      </ul>
    </section>

    <section id="sg-migrate" class="sg-sec">
      <h4>11. 기존 화면 옮기기</h4>
      <p class="ds-help">style.css의 옛 변수 이름은 그대로 두고, 값만 아래 표처럼 ds 토큰에 연결했어요. 그래서 모든 화면이 이 기준을 따라요. 새로 만드는 화면은 옛 변수 대신 ds 토큰과 부품(.ds-*)을 바로 써요.</p>
      <div class="table-wrap"><table class="sg-table">
        <thead><tr><th scope="col">옛 변수</th><th scope="col">새 토큰</th></tr></thead>
        <tbody>${MIGRATE.map(([a, b]) => `<tr><td><code>${a}</code></td><td><code>${b}</code></td></tr>`).join('')}</tbody>
      </table></div>
      <h5>옮긴 화면</h5>
      <ul class="sg-check sg-todo">
        <li>전체 화면 (2026-12-18): 색·글자 16px·굵기 400/500/700·버튼 44px·입력칸 44px·모서리·그림자</li>
        <li>버튼 옆 글자 정렬: 한 줄이면 가운데, 이름표가 위에 있는 입력칸 줄이면 입력칸 아래 끝에 맞춤</li>
        <li>관리 › 디자인 시스템 (이 페이지)</li>
      </ul>
      <h5>정렬 기준</h5>
      <ul class="sg-check">
        <li>버튼·입력칸·글자가 한 줄에 있으면 <code>align-items: center</code></li>
        <li>입력칸 위에 이름표가 있는 줄의 버튼·체크박스는 입력칸 높이(44px)에 맞춰 아래 끝 정렬</li>
        <li>이름표(dt) 옆 값 칸에 버튼이 있으면 이름표를 버튼 가운데 높이에</li>
        <li>표 칸 안의 글자 + 버튼은 한 줄 가운데 정렬, 좁으면 줄바꿈</li>
      </ul>
    </section>

    <section id="sg-source" class="sg-sec">
      <h4>12. 출처</h4>
      <ul class="sg-check">
        <li>체계: <a href="https://seed-design.io" target="_blank" rel="noopener">당근 SEED Design</a> (Apache-2.0) — 글자·간격·모서리·그림자 단계와 역할 색 이름을 참고</li>
        <li>접근성: KRDS(대한민국 정부 디자인 시스템), KWCAG 2.2</li>
        <li>문구: 토스 화면의 말투 원칙을 참고 (코드·UI 키트는 쓰지 않음)</li>
        <li>색: 열두 모임 A안 (로즈 · 금빛 · 자두빛 회색)</li>
      </ul>
    </section>
  </div>`;

  // 목차: 해당 섹션으로 부드럽게 (주소의 #/admin 경로는 유지)
  body.querySelectorAll('.sg-toc a, .ds-tabs a').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }));
  body.querySelectorAll('.sg-row .ds-chip').forEach((c) => c.addEventListener('click', () => {
    c.parentElement.querySelectorAll('.ds-chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
  }));
}
