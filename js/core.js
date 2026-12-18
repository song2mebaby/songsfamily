import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export const configured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_ANON_KEY.includes('YOUR-ANON');
export const sb = configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: 'pkce' } })
  : null;

export const state = {
  session: null,
  profile: null,
  persons: [],
  byId: new Map(),
  photoUrls: new Map(),
  members: [],
};

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nl2br = (t) => esc(t).replace(/\n/g, '<br>');

export const isAdmin = () => ['admin', 'superadmin'].includes(state.profile?.role);
export const isSuper = () => state.profile?.role === 'superadmin';
export const ROLE_LABEL = { superadmin: '슈퍼관리자', admin: '관리자', member: '구성원' };
export const uid = () => state.session?.user?.id;

export * from './dates.js';

// ---------- 공통 UI ----------
// ---------- 방문 통계 ----------
// 화면(메뉴·구성원 상세)마다 1건 기록하고, 실제로 보이는 동안의 체류 시간을 따로 보냄.
// 세션: 30분 동안 아무 화면도 열지 않으면 새 세션 (이 기기·브라우저 기준).
const SESSION_GAP = 30 * 60 * 1000;
const MAX_VIEW_S = 1800;
let curView = null;   // 지금 보고 있는 화면
let underView = null; // 구성원 상세 창 아래에 있는 메뉴 화면

function statSession() {
  const now = Date.now();
  let s = null;
  try { s = JSON.parse(localStorage.getItem('statSession') || 'null'); } catch { s = null; }
  if (!s || !s.id || now - s.last > SESSION_GAP) s = { id: crypto.randomUUID(), last: now };
  s.last = now;
  try { localStorage.setItem('statSession', JSON.stringify(s)); } catch { /* 저장 못 해도 계속 */ }
  return s.id;
}
const viewSecs = (v) => Math.min(MAX_VIEW_S, Math.round((v.ms + (v.since ? Date.now() - v.since : 0)) / 1000));
function pauseView(v) { if (v?.since) { v.ms += Date.now() - v.since; v.since = 0; } }
function resumeView(v) { if (v && !v.since && document.visibilityState === 'visible') v.since = Date.now(); }
function sendView(v, beacon = false) {
  if (!v) return;
  const secs = viewSecs(v);
  if (secs === v.sent) return;
  v.sent = secs;
  v.id.then((id) => {
    if (!id) return;
    const body = { p_id: id, p_secs: secs };
    const token = state.session?.access_token;
    if (beacon && token) {
      // 창을 닫을 때도 전송되도록 keepalive
      fetch(`${SUPABASE_URL}/rest/v1/rpc/set_view_duration`, {
        method: 'POST', keepalive: true,
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).catch(() => {});
    } else sb.rpc('set_view_duration', body).then(() => {}, () => {});
  });
}
function endView(v) { pauseView(v); sendView(v); }

let statBound = false;
function bindStat() {
  if (statBound) return;
  statBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { pauseView(curView); sendView(curView, true); }
    else { statSession(); resumeView(curView); }
  });
  window.addEventListener('pagehide', () => { pauseView(curView); sendView(curView, true); });
  // 구성원 상세 창을 닫으면 아래 메뉴 화면 시간을 이어서 셈
  document.getElementById('modal')?.addEventListener('close', () => {
    if (curView?.page !== 'person') return;
    endView(curView);
    curView = underView;
    underView = null;
    resumeView(curView);
  });
}

export function logView(page, target = null) {
  if (!sb || !state.profile || state.profile.status !== 'approved') return;
  bindStat();
  // 같은 화면을 다시 그린 경우(수정 취소·저장 후 상세 등)는 이어서 셈
  if (curView && curView.page === page && curView.target === target) return;
  const v = { page, target, ms: 0, since: 0, sent: -1 };
  v.id = sb.rpc('log_view', { p_page: page, p_target: target, p_session: statSession() }).then((r) => r.data ?? null, () => null);
  if (page === 'person') {
    if (curView && curView.page !== 'person') { endView(curView); underView = curView; }
    else endView(curView);
  } else {
    endView(curView);
    underView = null;
  }
  curView = v;
  resumeView(v);
}

export function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = 'toast'), 2600);
}

export function openModal(html, { wide = false } = {}) {
  const dlg = $('#modal');
  dlg.classList.toggle('wide', wide);
  $('#modalBody').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  const first = $('#modalBody').querySelector('h2');
  if (first) { first.tabIndex = -1; first.focus(); }
  return $('#modalBody');
}
// 꼭 끝내야 하는 창(임시 비밀번호 변경 등)은 잠가서 닫히지 않게
let modalLock = false;
export function setModalLock(v) {
  modalLock = v;
  const c = $('#modalClose'); if (c) c.hidden = v;
  const dlg = $('#modal');
  if (dlg && !dlg._lockBound) { dlg.addEventListener('cancel', (e) => { if (modalLock) e.preventDefault(); }); dlg._lockBound = true; }
}
export const closeModal = (force) => { if (modalLock && force !== true) return; $('#modal').close(); };

/** 사진 크게 보기 (상세 창 위에 겹쳐서 열림) */
export function openLightbox(src, caption = '') {
  const lb = $('#lightbox');
  $('#lbImg').src = src;
  $('#lbImg').alt = caption ? `${caption} 사진` : '사진';
  $('#lbCap').textContent = caption;
  if (!lb.dataset.ready) {
    lb.dataset.ready = '1';
    lb.querySelector('.lb-close').onclick = () => lb.close();
    // 바깥(어두운 배경)을 누르면 닫기
    lb.addEventListener('click', (e) => {
      const r = lb.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) lb.close();
    });
  }
  lb.showModal();
  lb.querySelector('.lb-close').focus();
}

export function confirmBox(message) {
  return window.confirm(message);
}

// ---------- 데이터 ----------
export async function loadPersons() {
  const { data, error } = await sb.rpc('list_persons');
  if (error) throw error;
  state.persons = data || [];
  state.byId = new Map(state.persons.map((p) => [p.id, p]));
  // 계배(23세 두 번째 부인): 부인 id → 남편 id, 남편 id → [부인들]
  const { data: sec } = await sb.from('second_spouses').select('person_id, husband_id');
  state.secondOf = new Map();
  state.secondWives = new Map();
  (sec || []).forEach((r) => {
    const w = state.byId.get(r.person_id);
    if (!w || !state.byId.has(r.husband_id)) return;
    state.secondOf.set(r.person_id, r.husband_id);
    if (!state.secondWives.has(r.husband_id)) state.secondWives.set(r.husband_id, []);
    state.secondWives.get(r.husband_id).push(w);
  });
  // 반장: 부모(아버지 우선) → 반장 인물
  const { data: lead } = await sb.from('leaders').select('parent_id, person_id');
  state.leaders = new Map((lead || []).map((l) => [l.parent_id, l.person_id]));
  const paths = state.persons.map((p) => p.photo_path).filter(Boolean);
  state.photoUrls = new Map();
  if (paths.length) {
    const { data: urls } = await sb.storage.from('photos').createSignedUrls(paths, 3600);
    (urls || []).forEach((u) => u.signedUrl && state.photoUrls.set(u.path, u.signedUrl));
  }
  return state.persons;
}

export async function loadMembers() {
  const { data } = await sb.rpc('member_directory');
  state.members = data || [];
  return state.members;
}

/** 반장 여부 (부모 아래 형제 대표 연락책) */
export const parentKey = (p) => p?.father_id || p?.mother_id || null;
export const isLeader = (p) => !!p && !!parentKey(p) && state.leaders?.get(parentKey(p)) === p.id;
export const LEADER_ICON = `<svg viewBox="0 0 20 22" width="18" height="20" aria-hidden="true" focusable="false">
  <path d="M6.2 11.5 3.6 20.5l3.3-1.6 2 3 1.6-9.2z" fill="#c0392b"/><path d="M13.8 11.5l2.6 9-3.3-1.6-2 3-1.6-9.2z" fill="#a93226"/>
  <circle cx="10" cy="8" r="7.2" fill="#e2b23c" stroke="#9a7413" stroke-width="1.2"/>
  <circle cx="10" cy="8" r="4.6" fill="none" stroke="#fff3c4" stroke-width="1"/>
  <path d="m10 4.9 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L6.8 7.2 9 6.9z" fill="#fff8dc"/></svg>`;
export const photoUrl = (p) => (p?.photo_path ? state.photoUrls.get(p.photo_path) : null);

/**
 * 이미지 자동 축소 → JPEG Blob
 * 긴 변 max px, 품질 q에서 시작해, maxKB를 넘으면 품질 → 크기 순으로 낮춰 용량 상한을 보장
 */
export function resizeImage(file, max = 800, q = 0.82, maxKB = 200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(img.src);
      const toBlob = (c, qq) => new Promise((r) => c.toBlob(r, 'image/jpeg', qq));
      let side = max, qq = q, blob = null;
      for (let i = 0; i < 12; i++) {
        const r = Math.min(1, side / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * r));
        c.height = Math.max(1, Math.round(img.height * r));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // 투명 PNG 배경
        ctx.drawImage(img, 0, 0, c.width, c.height);
        blob = await toBlob(c, qq);
        if (!blob) return reject(new Error('이미지 변환 실패'));
        if (blob.size <= maxKB * 1024) break;
        if (qq > 0.6) qq = Math.round((qq - 0.08) * 100) / 100; else side = Math.round(side * 0.85);
      }
      resolve(blob);
    };
    img.onerror = () => reject(new Error('이미지를 읽지 못했어요'));
    img.src = URL.createObjectURL(file);
  });
}
