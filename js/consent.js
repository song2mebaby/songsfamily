// 이용약관 · 개인정보 수집·이용 동의 (가입 필수)
// - 이메일 가입: 가입 양식의 체크박스 → 가입 정보(consent_version)로 함께 저장
// - 카카오 가입·기존 가입자·약관이 바뀐 경우: 로그인하면 동의 창을 먼저 띄우고, 동의해야 계속 이용
import { sb, state, esc, openModal, setModalLock, closeModal } from './core.js';

export const CONSENT_VERSION = '1.0';
export const needsConsent = (p) => !!p && p.consent_version !== CONSENT_VERSION;

const PRIVACY_SUMMARY = `
  <div class="table-wrap"><table class="consent-table">
    <caption class="sr-only">개인정보 수집·이용 안내</caption>
    <tbody>
      <tr><th scope="row">목적</th><td>가족 확인과 가입 승인, 로그인, 가계도·호칭 보기, 가족 소식과 기념일 안내, 잘못된 접근 방지</td></tr>
      <tr><th scope="row">항목</th><td>(필수) 이름, 이메일, 비밀번호, 가입 사유 · 가계도의 이름·성별·세·가족 관계<br>(선택) 생년월일, 사진, 연락처, 거주지역 등 · (자동) 접속 일시, 기기 종류, 방문 기록</td></tr>
      <tr><th scope="row">보관</th><td>탈퇴하면 계정은 바로 삭제 · 가계도 정보는 모임 운영 동안 보관하고 요청하면 삭제</td></tr>
      <tr><th scope="row">맡기는 곳</th><td>Supabase(저장, 서울), GitHub(화면·백업, 미국), Google(알림 메일·글꼴, 미국), 카카오(로그인)</td></tr>
    </tbody>
  </table></div>
  <p class="small muted">동의하지 않을 수 있어요. 다만 필수 항목에 동의하지 않으면 가입할 수 없어요.</p>`;

/** 동의 체크 묶음 HTML (prefix 로 id 를 나눔) */
export function consentFields(prefix) {
  return `
  <fieldset class="consent" id="${prefix}Consent">
    <legend>약관 동의</legend>
    <label class="check consent-all"><input type="checkbox" data-consent-all> <b>모두 동의해요</b></label>
    <label class="check"><input type="checkbox" name="c_terms" data-consent required> [필수] 이용약관에 동의해요</label>
    <a class="consent-link" href="terms.html" target="_blank" rel="noopener">이용약관 보기<span class="sr-only"> (새 창)</span></a>
    <label class="check"><input type="checkbox" name="c_privacy" data-consent required> [필수] 개인정보 수집·이용과 국외 이전에 동의해요</label>
    <details class="consent-more"><summary>수집·이용 내용 보기</summary>${PRIVACY_SUMMARY}
      <a href="privacy.html" target="_blank" rel="noopener">개인정보처리방침 전체 보기<span class="sr-only"> (새 창)</span></a></details>
    <label class="check"><input type="checkbox" name="c_age" data-consent required> [필수] 만 14세 이상이에요</label>
  </fieldset>`;
}

/** 체크박스 연결: 모두 동의 ↔ 개별 동의 */
export function bindConsent(root) {
  const all = root.querySelector('[data-consent-all]');
  const items = [...root.querySelectorAll('[data-consent]')];
  if (!all) return;
  all.onchange = () => items.forEach((c) => (c.checked = all.checked));
  items.forEach((c) => (c.onchange = () => (all.checked = items.every((x) => x.checked))));
}
/** 모두 체크했는지. 아니면 안내 문구 반환 */
export function consentError(root) {
  const miss = [...root.querySelectorAll('[data-consent]')].find((c) => !c.checked);
  if (!miss) return '';
  miss.focus();
  return '필수 항목(이용약관, 개인정보 수집·이용, 만 14세 이상)에 모두 동의해 주세요.';
}

/** 로그인 뒤 동의 창: 동의해야 닫힘. 로그아웃도 할 수 있음 */
let gate = null;
export function openConsentGate() {
  if (gate) return gate;
  gate = new Promise((resolve) => {
    const changed = !!state.profile?.consent_version;
    const body = openModal(`
      <h2>${changed ? '약관이 바뀌었어요' : '약관 동의가 필요해요'}</h2>
      <p>${esc(state.profile?.display_name || '')}님, 송가네 열두 모임을 계속 이용하려면 아래 내용에 동의해 주세요.
        ${changed ? `(버전 ${esc(state.profile.consent_version)} → ${CONSENT_VERSION})` : ''}</p>
      <form id="gateForm" novalidate>
        ${consentFields('gate')}
        <p class="msg" id="gateMsg" role="alert"></p>
        <div class="actions">
          <button type="button" class="btn ghost" id="gateOut">동의하지 않고 로그아웃</button>
          <button type="submit" class="btn primary">동의하고 계속하기</button>
        </div>
      </form>`);
    setModalLock(true);
    const form = body.querySelector('#gateForm');
    bindConsent(form);
    body.querySelector('#gateOut').onclick = async () => {
      setModalLock(false); closeModal(true); gate = null;
      await sb.auth.signOut({ scope: 'local' });
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const msg = body.querySelector('#gateMsg');
      const bad = consentError(form);
      if (bad) { msg.textContent = bad; return; }
      const { data: at, error } = await sb.rpc('agree_terms', { p_version: CONSENT_VERSION });
      if (error) { msg.textContent = '저장하지 못했어요. 잠시 뒤 다시 해 주세요. ' + error.message; return; }
      Object.assign(state.profile, { consent_version: CONSENT_VERSION, terms_agreed_at: at, privacy_agreed_at: at, age14_confirmed: true });
      setModalLock(false); closeModal(true);
      gate = null;
      resolve(true);
    };
  });
  return gate;
}
