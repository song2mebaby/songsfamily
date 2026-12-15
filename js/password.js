// 비밀번호 찾기(재설정 메일) · 새 비밀번호 설정
import { sb, $, esc, toast, openModal, closeModal, setModalLock } from './core.js';

const authErr = (m = '') =>
  /rate limit|too many|seconds/i.test(m) ? '메일을 너무 자주 요청했어요. 잠시 뒤(1분~1시간) 다시 해 주세요.'
  : /not authorized|Email address not authorized/i.test(m) ? '이 주소로는 아직 메일을 보낼 수 없어요. 관리자에게 알려 주세요. (메일 발송 설정 필요)'
  : /same.*password|different from the old/i.test(m) ? '지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.'
  : /at least|weak|short/i.test(m) ? '비밀번호가 너무 짧아요. 6자 이상으로 정해 주세요.'
  : /session|expired|invalid/i.test(m) ? '링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요.'
  : m || '알 수 없는 오류예요.';

/** 비밀번호 찾기: 이메일로 재설정 링크 보내기 */
export function openForgot(email = '') {
  const body = openModal(`
    <form id="fpForm" novalidate>
      <h2>비밀번호 찾기</h2>
      <p>가입한 이메일을 적으면 <strong>비밀번호 재설정 링크</strong>를 메일로 보내드려요.</p>
      <label>이메일 <input type="email" name="email" autocomplete="email" required value="${esc(email)}"></label>
      <p class="msg" id="fpMsg" role="status" aria-live="polite"></p>
      <ul class="dots small muted">
        <li>메일이 안 보이면 <strong>스팸함</strong>도 확인해 주세요.</li>
        <li>링크는 <strong>요청한 기기·브라우저</strong>에서 열어야 해요.</li>
        <li>카카오로 가입했다면 비밀번호가 없어요. 카카오로 로그인해 주세요.</li>
      </ul>
      <div class="actions"><button type="button" class="btn ghost" data-x>닫기</button><button type="submit" class="btn primary">재설정 메일 보내기</button></div>
    </form>`);
  body.querySelector('[data-x]').onclick = closeModal;
  body.querySelector('#fpForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, msg = $('#fpMsg'), btn = f.querySelector('[type=submit]');
    const mail = f.email.value.trim();
    msg.classList.remove('ok');
    if (!/^\S+@\S+\.\S+$/.test(mail)) { msg.textContent = '이메일 주소를 확인해 주세요.'; return f.email.focus(); }
    btn.disabled = true; msg.textContent = '보내는 중…';
    localStorage.setItem('pwResetAt', String(Date.now()));
    const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname });
    btn.disabled = false;
    if (error) { msg.textContent = authErr(error.message); return; }
    msg.classList.add('ok');
    msg.textContent = `${mail} 으로 메일을 보냈어요. 메일의 링크를 누르면 새 비밀번호를 정하는 창이 열려요. (가입하지 않은 주소면 메일이 가지 않아요)`;
  };
}

/** 새 비밀번호 설정 (재설정 링크로 들어왔을 때, 또는 내 정보에서 변경) */
export function openNewPassword({ recovery = false, forced = false } = {}) {
  const body = openModal(`
    <form id="npForm" novalidate>
      <h2>${recovery || forced ? '새 비밀번호 정하기' : '비밀번호 변경'}</h2>
      ${forced ? '<p><strong>임시 비밀번호로 로그인했어요.</strong> 계속 쓰려면 앞으로 쓸 새 비밀번호를 정해 주세요.</p>'
        : recovery ? '<p>재설정 링크로 들어왔어요. 앞으로 쓸 비밀번호를 정해 주세요.</p>' : ''}
      <label>새 비밀번호 (6자 이상) <input type="password" name="pw" minlength="6" autocomplete="new-password" required></label>
      <label>새 비밀번호 확인 <input type="password" name="pw2" minlength="6" autocomplete="new-password" required></label>
      <p class="msg" id="npMsg" role="alert"></p>
      <div class="actions">${recovery || forced ? '' : '<button type="button" class="btn ghost" data-x>취소</button>'}<button type="submit" class="btn primary">저장</button></div>
    </form>`);
  body.querySelector('[data-x]')?.addEventListener('click', closeModal);
  if (forced) setModalLock(true);
  body.querySelector('#npForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, msg = $('#npMsg'), btn = f.querySelector('[type=submit]');
    if (f.pw.value.length < 6) { msg.textContent = '비밀번호는 6자 이상이어야 해요.'; return f.pw.focus(); }
    if (f.pw.value !== f.pw2.value) { msg.textContent = '두 비밀번호가 달라요. 다시 확인해 주세요.'; return f.pw2.focus(); }
    btn.disabled = true; msg.textContent = '';
    const { error } = await sb.auth.updateUser({ password: f.pw.value, data: { must_change_pw: false } });
    btn.disabled = false;
    if (error) { msg.textContent = '저장하지 못했어요. ' + authErr(error.message); return; }
    localStorage.removeItem('pwResetAt');
    setModalLock(false);
    closeModal();
    toast('비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요.');
  };
}
