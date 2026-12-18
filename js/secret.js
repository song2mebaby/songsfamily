// 화면 엿보기 대비: 연락처·이메일·임시 비밀번호를 일부 가리고, 눈 아이콘으로 잠깐 보기
// - 보기를 누르면 15초 뒤 저절로 다시 가려짐
// - 눈 아이콘 클릭은 app.js 에서 문서 전체에 한 번만 연결 (bindSecrets)
import { esc } from './core.js';

const REHIDE_MS = 15000;
export const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const stars = (n) => '*'.repeat(Math.max(1, n));

export function maskPhone(v) {
  const d = String(v);
  const m = d.match(/^(\D*\d{2,3})(\D*)(\d{3,4})(\D*)(\d{4})(.*)$/);
  if (m) return `${m[1]}${m[2]}${stars(m[3].length)}${m[4]}${m[5]}${m[6]}`;
  return d.length > 4 ? stars(d.length - 4) + d.slice(-4) : stars(d.length);
}
export function maskEmail(v) {
  const [id, dom] = String(v).split('@');
  if (!dom) return maskText(v);
  const keep = id.length <= 2 ? 1 : 2;
  return `${id.slice(0, keep)}${stars(id.length - keep)}@${dom}`;
}
export function maskText(v) {
  const t = String(v);
  const keep = t.length <= 2 ? 1 : t.length <= 5 ? 2 : 3;
  return t.slice(0, keep) + stars(t.length - keep);
}

const eyeBtn = (label, extra = '') =>
  `<button type="button" class="eye-btn" aria-pressed="false" aria-label="${esc(label)} 전체 보기" title="${esc(label)} 보기" ${extra}>${EYE}</button>`;

/** 글자로 보여 주는 값: masked 는 가린 글자, realHtml 은 보일 때의 HTML(이미 이스케이프된 것) */
export const secretVal = (label, masked, realHtml) => `<span class="secret">
    <span class="sv-mask">${esc(masked)}</span><span class="sv-real" hidden>${realHtml}</span>${eyeBtn(label)}
  </span>`;

/** 입력칸: 값이 점(●)으로 가려진 입력칸 + 눈 아이콘 */
export const secretInput = (label, inputHtml) =>
  `<span class="field-secret">${inputHtml.replace('<input ', '<input data-masked ')}${eyeBtn(label, 'data-for-input')}</span>`;

function setShown(btn, show) {
  const box = btn.closest('.secret, .field-secret');
  if (!box) return;
  if (box.classList.contains('secret')) {
    box.querySelector('.sv-mask').hidden = show;
    box.querySelector('.sv-real').hidden = !show;
  } else {
    box.querySelector('input')?.classList.toggle('is-shown', show);
  }
  btn.setAttribute('aria-pressed', String(show));
  btn.innerHTML = show ? EYE_OFF : EYE;
  const label = btn.getAttribute('aria-label').replace(/ (전체 보기|가리기)$/, '');
  btn.setAttribute('aria-label', `${label} ${show ? '가리기' : '전체 보기'}`);
  btn.title = `${label} ${show ? '가리기' : '보기'}`;
  clearTimeout(btn._t);
  if (show) btn._t = setTimeout(() => btn.isConnected && setShown(btn, false), REHIDE_MS);
}

export function bindSecrets(root = document) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('.eye-btn');
    if (!btn) return;
    e.preventDefault();
    setShown(btn, btn.getAttribute('aria-pressed') !== 'true');
  });
}
