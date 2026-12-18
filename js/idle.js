// 자동 로그아웃: 아무것도 하지 않은 시간이 길면 이 기기에서 로그아웃
// - 관리자·슈퍼관리자 1시간, 구성원 6시간 (「개인정보의 안전성 확보조치 기준」 제6조 제4항 취지)
// - 마지막 사용 시각은 이 기기의 모든 탭이 같이 씀(localStorage). 휴대폰을 덮어 둔 동안도 포함
import { sb, state } from './core.js';

const KEY = 'lastActive';
export const IDLE_HOURS = { admin: 1, superadmin: 1, member: 6 };
const limitMs = () => (IDLE_HOURS[state.profile?.role] ?? 6) * 3600e3;
let lastWrite = 0;

const read = () => { try { return Number(localStorage.getItem(KEY) || 0); } catch { return 0; } };
export function touch(force = false) {
  const now = Date.now();
  if (!force && now - lastWrite < 30e3) return; // 30초에 한 번만 기록
  lastWrite = now;
  try { localStorage.setItem(KEY, String(now)); } catch { /* 저장소 사용 불가 */ }
}
export const idleExpired = () => { const t = read(); return t > 0 && Date.now() - t > limitMs(); };

export async function idleLogout() {
  try { localStorage.removeItem(KEY); sessionStorage.setItem('idleLogout', String(IDLE_HOURS[state.profile?.role] ?? 6)); } catch { /* 무시 */ }
  await sb.auth.signOut({ scope: 'local' });
}

export function startIdleWatch() {
  const act = () => { if (state.session) touch(); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((ev) => addEventListener(ev, act, { passive: true, capture: true }));
  const check = () => { if (state.session && state.profile && idleExpired()) idleLogout(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('focus', check);
  setInterval(check, 60e3);
}
