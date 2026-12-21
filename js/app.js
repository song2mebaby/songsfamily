import { SITE_TITLE } from '../config.js';
import { sb, configured, state, $, $$, esc, toast, loadPersons, loadMembers, isAdmin, closeModal, openModal, logView } from './core.js';
import { renderDashboard } from './dashboard.js';
import { renderFamily } from './family.js';
import { renderBoard, renderNotices, renderIssues } from './board.js';
import { renderPolls } from './polls.js';
import { renderAdmin } from './admin.js';
import { renderOrigin } from './origin.js';
import { renderRecords } from './records.js';
import { renderHanja } from './hanja.js';
import { renderMe } from './me.js';
import { openForgot, openNewPassword } from './password.js';
import { touch, idleExpired, idleLogout, startIdleWatch } from './idle.js';
import { bindSecrets } from './secret.js';
import { CONSENT_VERSION, consentFields, bindConsent, consentError, needsConsent, openConsentGate } from './consent.js';

document.title = SITE_TITLE;
$('#siteTitle').textContent = SITE_TITLE;

const panes = ['viewSetup', 'viewAuth', 'viewPending', 'view'];
function show(id) {
  panes.forEach((v) => ($('#' + v).hidden = v !== id));
  const inApp = id === 'view';
  $('#mainNav').hidden = !inApp;
  $('#userBox').hidden = !state.session;
  $('#btnLogout').hidden = !state.session;
}

if (!configured) {
  show('viewSetup');
} else {
  init();
}

function init() {
  $('#signupConsent').innerHTML = consentFields('signup');
  bindConsent($('#formSignup'));
  startIdleWatch();
  bindSecrets();
  const redirectTo = location.origin + location.pathname;
  const setMsg = (t, ok = false) => { const m = $('#authMsg'); m.textContent = t; m.classList.toggle('ok', ok); };

  // ---------- 로그인 UI ----------
  const tab = (login) => {
    $('#tabLogin').setAttribute('aria-selected', String(login));
    $('#tabSignup').setAttribute('aria-selected', String(!login));
    $('#formLogin').hidden = !login;
    $('#formSignup').hidden = login;
    setMsg('');
  };
  $('#tabLogin').onclick = () => tab(true);
  $('#tabSignup').onclick = () => tab(false);

  $('#formLogin').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setMsg('로그인 중…', true);
    // 로그인은 login 함수를 거침: 5번 틀리면 60분 동안 그 계정과 IP 로그인 차단
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const { data: r, error: err } = await sb.functions.invoke('login', { body: { email: f.get('email'), password: f.get('password') } });
      const body = err ? await err.context?.json?.().catch(() => null) : r;
      if (!body?.access_token) {
        setMsg(body?.error || '로그인하지 못했어요. 잠시 뒤 다시 해 주세요.');
        e.target.password.value = '';
        return;
      }
      const { error } = await sb.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
      if (error) setMsg('로그인하지 못했어요. ' + error.message);
    } finally { btn.disabled = false; }
  };
  // 가입 신청 사유: 한글·영문·숫자·띄어쓰기만, 200자까지
  const REASON_OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9\s]*$/;
  const reasonCheck = (v) => !v.trim() ? '가입 신청 메모를 적어 주세요. 예: 송영보의 아들 송승현입니다'
    : v.length > 200 ? '가입 신청 메모는 200자까지 적을 수 있어요.'
    : !REASON_OK.test(v) ? '가입 신청 메모에는 한글·영문·숫자만 쓸 수 있어요. 특수문자와 한자는 빼 주세요.' : '';
  $('#signupReason').oninput = (e) => {
    const v = e.target.value;
    $('#reasonCount').textContent = `${v.length} / 200${REASON_OK.test(v) ? '' : ' · 특수문자·한자는 쓸 수 없어요'}`;
    $('#reasonCount').classList.toggle('bad', !REASON_OK.test(v));
  };
  $('#formSignup').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const reason = String(f.get('reason') || '').trim();
    const bad = reasonCheck(reason);
    if (bad) { setMsg(bad); return $('#signupReason').focus(); }
    const cBad = consentError($('#formSignup'));
    if (cBad) return setMsg(cBad);
    setMsg('가입 신청 중…', true);
    const { data, error } = await sb.auth.signUp({
      email: f.get('email'), password: f.get('password'),
      options: { data: { display_name: f.get('name'), join_reason: reason, consent_version: CONSENT_VERSION }, emailRedirectTo: redirectTo },
    });
    if (error) return setMsg(error.message);
    if (!data.session) setMsg('확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.', true);
  };
  $('#btnForgot').onclick = () => openForgot($('#formLogin').email.value.trim());
  // 재설정 메일 링크로 돌아온 경우 (?code=… 가 붙어 옴)
  const cameWithCode = /[?&]code=/.test(location.search);
  // 내 정보에서 카카오 연결을 하고 돌아온 경우: 결과만 알려 줌 (재설정 창과 헷갈리지 않게)
  const linking = sessionStorage.getItem('kakaoLinking') === '1';
  if (linking) {
    sessionStorage.removeItem('kakaoLinking');
    const q = new URLSearchParams(location.search + '&' + location.hash.replace(/^#[^?]*\??/, ''));
    const err = q.get('error_description') || q.get('error');
    if (err) {
      history.replaceState(null, '', location.pathname + '#/me');
      setTimeout(() => toast(/already|exists|linked/i.test(err)
        ? '이 카카오 계정은 이미 다른 가입 계정에 연결돼 있어요. 관리자에게 알려 주세요.'
        : '카카오를 연결하지 못했어요. ' + err, true), 1500);
    } else if (cameWithCode) setTimeout(() => toast('카카오 계정을 연결했어요. 다음부터 카카오로도 로그인할 수 있어요.'), 1500);
  }
  let recoveryShown = false;
  const showRecovery = () => {
    if (recoveryShown) return;
    recoveryShown = true;
    if (cameWithCode) history.replaceState(null, '', location.pathname + location.hash);
    // 첫 화면 그리기(모달 닫힘)가 끝난 뒤에 열기
    const t0 = Date.now();
    const wait = () => {
      const ready = !$('#view').hidden || !$('#viewPending').hidden;
      if (ready || Date.now() - t0 > 10000) setTimeout(() => openNewPassword({ recovery: true }), 600);
      else setTimeout(wait, 200);
    };
    wait();
  };
  $('#btnKakao').onclick = async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo } });
    if (error) setMsg(error.message);
  };
  $('#btnLogout').onclick = () => sb.auth.signOut({ scope: 'local' }); // 이 기기만 (모든 기기는 내 정보에서)
  $('#btnRecheck').onclick = () => boot();

  // ---------- 모달 공통 ----------
  const modal = $('#modal');
  $('#modalClose').onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  // ---------- 세션 ----------
  sb.auth.onAuthStateChange((evt, session) => {
    const changed = (session?.user?.id || null) !== (state.session?.user?.id || null);
    state.session = session;
    if (evt === 'SIGNED_IN' && changed) { sessionStorage.setItem('justLoggedIn', '1'); touch(true); }
    // 비밀번호 재설정 링크: 이벤트로 알거나, 요청 1시간 안에 코드로 로그인된 경우
    const resetAt = Number(localStorage.getItem('pwResetAt') || 0);
    if (evt === 'PASSWORD_RECOVERY' || (!linking && session && cameWithCode && Date.now() - resetAt < 3600e3)) showRecovery();
    if (evt === 'INITIAL_SESSION' || changed) setTimeout(boot, 0);
  });

  window.addEventListener('hashchange', () => { if (state.profile?.status === 'approved') route(); });
  document.addEventListener('pending-changed', refreshPending);
}

// ---------- 시작 ----------
async function boot() {
  if (!state.session) {
    state.profile = null;
    const idleH = sessionStorage.getItem('idleLogout');
    if (idleH) {
      sessionStorage.removeItem('idleLogout');
      const m = $('#authMsg');
      m.textContent = `${idleH}시간 동안 사용하지 않아 개인정보 보호를 위해 자동으로 로그아웃했어요. 다시 로그인해 주세요.`;
      m.classList.add('ok');
    }
    return show('viewAuth');
  }
  // PKCE 로그인 후 주소창의 ?code= 정리
  if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);

  const { data: profile, error } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
  state.profile = profile;
  $('#whoami').textContent = profile ? `${profile.display_name}${profile.role === 'superadmin' ? ' · 슈퍼관리자' : profile.role === 'admin' ? ' · 관리자' : ''}` : '';

  logAccess();

  // 약관 동의가 없거나 약관이 바뀐 경우: 동의해야 계속 (승인 대기 중인 사람 포함)
  if (profile && needsConsent(profile)) await openConsentGate();

  if (error || !profile || profile.status !== 'approved') {
    show('viewPending');
    $('#pendingText').textContent = error
      ? '정보를 불러오지 못했어요: ' + error.message
      : profile?.status === 'rejected'
        ? '가입이 승인되지 않았어요. 관리자에게 문의해 주세요.'
        : '관리자가 가입을 승인하면 들어올 수 있어요.';
    $('#pendingKakao').hidden = profile?.status === 'rejected';
    // 사유가 없으면(카카오 가입 등) 여기서 적게 함
    const rf = $('#formReason');
    rf.hidden = !profile || profile.status === 'rejected' || !!profile.join_reason;
    rf.onsubmit = async (ev) => {
      ev.preventDefault();
      const v = rf.reason.value.trim();
      const bad = reasonCheck(v);
      if (bad) { $('#reasonMsg').textContent = bad; return rf.reason.focus(); }
      const { error: er } = await sb.rpc('set_join_reason', { p_reason: v });
      $('#reasonMsg').textContent = er ? '저장하지 못했어요. ' + er.message : '저장했어요. 카카오톡 채팅방에도 알려 주세요.';
      if (!er) rf.hidden = true;
    };
    return;
  }

  // 오래 쓰지 않은 기기면 화면을 보여 주기 전에 로그아웃 (관리자 1시간, 구성원 6시간)
  if (idleExpired()) return idleLogout();
  touch(true);
  $('#navAdmin').hidden = !isAdmin();
  show('view');
  // 관리자가 발급한 임시 비밀번호로 로그인한 경우: 새 비밀번호를 정해야 계속 쓸 수 있음
  if (state.session.user.user_metadata?.must_change_pw) {
    setTimeout(() => openNewPassword({ forced: true }), 300);
  }
  try {
    await Promise.all([loadPersons(), loadMembers()]);
  } catch (e) {
    toast('구성원 정보를 불러오지 못했어요: ' + e.message, true);
  }
  refreshPending();
  await route();
  if (!state.session.user.user_metadata?.must_change_pw) showWelcome();
}

// 가입 승인 후 처음 들어왔을 때 한 번: 내 정보·가족 정보 등록 안내
const WELCOME_VER = '1';
function showWelcome(force = false) {
  const key = 'welcomeSeen:' + state.session.user.id;
  try { if (!force && localStorage.getItem(key) === WELCOME_VER) return; } catch { /* 저장소 못 쓰면 그냥 보여 줌 */ }
  const body = openModal(`
    <h2>환영해요! 가족 정보를 채워 주세요</h2>
    <p>송가네 열두 모임은 가족이 함께 채워 가는 가계도예요. 다른 가족들을 위해 아래를 꼭 부탁드려요.</p>
    <ol class="welcome-list">
      <li><b>생년월일은 꼭 적어 주세요.</b><br><span class="muted small">생일 알림과 나이·항렬 확인에 쓰여요.</span></li>
      <li><b>사진 등록을 권장해요.</b><br><span class="muted small">오랜만에 만나도 서로 알아볼 수 있어요.</span></li>
      <li><b>직계 가족 정보를 꼼꼼히 확인해 주세요.</b><br><span class="muted small">부모님과 자녀들이 빠짐없이, 이름·생년월일이 맞게 등록되어 있는지 보고 없거나 틀리면 고쳐 주세요.</span></li>
    </ol>
    <div class="actions">
      <button type="button" class="btn" id="wcLater">나중에 할게요</button>
      <button type="button" class="btn primary" id="wcGo">내 정보 채우러 가기</button>
    </div>`);
  const done = () => { try { localStorage.setItem(key, WELCOME_VER); } catch { /* 무시 */ } closeModal(); };
  body.querySelector('#wcLater').onclick = done;
  body.querySelector('#wcGo').onclick = () => { done(); location.hash = '#/me'; };
  $('#modal').addEventListener('close', () => { try { localStorage.setItem(key, WELCOME_VER); } catch { /* 무시 */ } }, { once: true });
}

function logAccess() {
  const key = 'accessLogged:' + state.session.user.id;
  const login = sessionStorage.getItem('justLoggedIn');
  if (!login && sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  sessionStorage.removeItem('justLoggedIn');
  sb.rpc('log_access', { p_event: login ? 'login' : 'visit', p_ua: navigator.userAgent }).then(() => {});
}

async function refreshPending() {
  if (!isAdmin()) return;
  const { count } = await sb.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  const b = $('#pendingBadge');
  b.hidden = !count;
  b.textContent = count ? `${count}` : '';
  b.setAttribute('aria-label', `승인 대기 ${count || 0}명`);
}

// ---------- 라우터 ----------
const ROUTES = {
  '': renderDashboard,
  me: renderMe,
  family: renderFamily,
  records: renderRecords,
  origin: renderOrigin,
  hanja: renderHanja,
  board: renderBoard,
  notices: renderNotices,
  issues: renderIssues,
  polls: renderPolls,
  admin: (v, sub) => (isAdmin() ? renderAdmin(v, sub) : (v.innerHTML = '<p class="empty">관리자만 볼 수 있어요.</p>')),
};

async function route() {
  if ($('#modal').open) closeModal();
  const [, name = '', sub] = (location.hash.replace(/^#/, '') || '/').split('/');
  const fn = ROUTES[name] || renderDashboard;
  $$('#mainNav a').forEach((a) => {
    const target = a.getAttribute('href').replace(/^#\/?/, '');
    const cur = ['notices', 'issues', 'polls'].includes(name) ? 'board' : name;
    if (target === cur) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const view = $('#view');
  view.innerHTML = '<p class="muted">불러오는 중…</p>';
  logView(ROUTES[name] ? name || 'dashboard' : 'dashboard');
  try {
    await fn(view, sub);
  } catch (e) {
    view.innerHTML = `<p class="msg">오류가 발생했어요: ${esc(e.message)}</p>`;
  }
  const h = view.querySelector('h2');
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}
