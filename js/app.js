import { SITE_TITLE } from '../config.js';
import { sb, configured, state, $, $$, esc, toast, loadPersons, loadMembers, isAdmin, closeModal } from './core.js';
import { renderDashboard } from './dashboard.js';
import { renderFamily } from './family.js';
import { renderNotices, renderIssues } from './board.js';
import { renderPolls } from './polls.js';
import { renderAdmin } from './admin.js';
import { renderOrigin } from './origin.js';
import { renderMe } from './me.js';

document.title = SITE_TITLE;
$('#siteTitle').textContent = SITE_TITLE;

const panes = ['viewSetup', 'viewAuth', 'viewPending', 'view'];
function show(id) {
  panes.forEach((v) => ($('#' + v).hidden = v !== id));
  const inApp = id === 'view';
  $('#mainNav').hidden = !inApp;
  $('#userBox').hidden = !state.session;
  $('#btnLogout').hidden = !state.session;
  $('#hdrHelp').hidden = inApp; // 로그인 후에는 메뉴(GNB)의 도움말 사용
}

if (!configured) {
  show('viewSetup');
} else {
  init();
}

function init() {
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
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) setMsg(/Invalid/i.test(error.message) ? '이메일 또는 비밀번호가 맞지 않아요.' : /confirm/i.test(error.message) ? '메일 인증을 먼저 완료해 주세요.' : error.message);
  };
  $('#formSignup').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setMsg('가입 신청 중…', true);
    const { data, error } = await sb.auth.signUp({
      email: f.get('email'), password: f.get('password'),
      options: { data: { display_name: f.get('name') }, emailRedirectTo: redirectTo },
    });
    if (error) return setMsg(error.message);
    if (!data.session) setMsg('확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.', true);
  };
  $('#btnKakao').onclick = async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo } });
    if (error) setMsg(error.message);
  };
  $('#btnLogout').onclick = () => sb.auth.signOut();
  $('#btnRecheck').onclick = () => boot();

  // ---------- 모달 공통 ----------
  const modal = $('#modal');
  $('#modalClose').onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  // ---------- 세션 ----------
  sb.auth.onAuthStateChange((evt, session) => {
    const changed = (session?.user?.id || null) !== (state.session?.user?.id || null);
    state.session = session;
    if (evt === 'SIGNED_IN' && changed) sessionStorage.setItem('justLoggedIn', '1');
    if (evt === 'INITIAL_SESSION' || changed) setTimeout(boot, 0);
  });

  window.addEventListener('hashchange', () => { if (state.profile?.status === 'approved') route(); });
  document.addEventListener('pending-changed', refreshPending);
}

// ---------- 시작 ----------
async function boot() {
  if (!state.session) {
    state.profile = null;
    return show('viewAuth');
  }
  // PKCE 로그인 후 주소창의 ?code= 정리
  if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);

  const { data: profile, error } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
  state.profile = profile;
  $('#whoami').textContent = profile ? `${profile.display_name}${profile.role === 'admin' ? ' · 관리자' : ''}` : '';

  logAccess();

  if (error || !profile || profile.status !== 'approved') {
    show('viewPending');
    $('#pendingText').textContent = error
      ? '정보를 불러오지 못했어요: ' + error.message
      : profile?.status === 'rejected'
        ? '가입이 승인되지 않았어요. 관리자에게 문의해 주세요.'
        : '관리자가 가입을 승인하면 들어올 수 있어요.';
    return;
  }

  $('#navAdmin').hidden = !isAdmin();
  show('view');
  try {
    await Promise.all([loadPersons(), loadMembers()]);
  } catch (e) {
    toast('구성원 정보를 불러오지 못했어요: ' + e.message, true);
  }
  refreshPending();
  route();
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
  origin: renderOrigin,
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
    if (target === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const view = $('#view');
  view.innerHTML = '<p class="muted">불러오는 중…</p>';
  try {
    await fn(view, sub);
  } catch (e) {
    view.innerHTML = `<p class="msg">오류가 발생했어요: ${esc(e.message)}</p>`;
  }
  const h = view.querySelector('h2');
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}
