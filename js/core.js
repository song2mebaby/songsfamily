import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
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

export const isAdmin = () => state.profile?.role === 'admin';
export const uid = () => state.session?.user?.id;

export * from './dates.js';

// ---------- 공통 UI ----------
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
export const closeModal = () => $('#modal').close();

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

export const photoUrl = (p) => (p?.photo_path ? state.photoUrls.get(p.photo_path) : null);

/** 이미지 축소 후 JPEG Blob (최대 800px) */
export function resizeImage(file, max = 800) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지 변환 실패'))), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('이미지를 읽지 못했어요'));
    img.src = URL.createObjectURL(file);
  });
}
