// 구성원 사진 여러 장 (대표 1 + 추가 최대 4) · 슬라이드
import { sb, esc, openLightbox, photoUrl } from './core.js';

export const EXTRA_MAX = 4;

/** 추가 사진 목록 [{id, path, url}] */
export async function loadExtraPhotos(pid) {
  if (!pid) return [];
  const { data } = await sb.from('person_photos').select('id, path').eq('person_id', pid)
    .order('sort_order').order('created_at');
  if (!data?.length) return [];
  const { data: urls } = await sb.storage.from('photos').createSignedUrls(data.map((d) => d.path), 3600);
  const map = new Map((urls || []).map((u) => [u.path, u.signedUrl]));
  return data.map((d) => ({ ...d, url: map.get(d.path) })).filter((d) => d.url);
}

/** 상세 화면 슬라이드: 대표 사진 + 추가 사진 */
export async function mountGallery(el, p) {
  const extras = await loadExtraPhotos(p.id);
  const main = photoUrl(p);
  const urls = [main, ...extras.map((x) => x.url)].filter(Boolean);
  if ((main ? urls.length < 2 : !urls.length) || !el.isConnected) return;
  el.hidden = false;
  el.innerHTML = `
    <div class="gal-track" tabindex="0" aria-label="${esc(p.name)} 사진 ${urls.length}장, 옆으로 넘겨 보세요">
      ${urls.map((u, i) => `<button type="button" class="gal-slide" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기">
        <img src="${esc(u)}" alt="${esc(p.name)} 사진 ${i + 1}" loading="lazy"></button>`).join('')}
    </div>
    <button type="button" class="gal-nav prev" aria-label="이전 사진">‹</button>
    <button type="button" class="gal-nav next" aria-label="다음 사진">›</button>
    <div class="gal-dots" aria-hidden="true">${urls.map((_, i) => `<span${i ? '' : ' class="on"'}></span>`).join('')}</div>
    <span class="gal-count" aria-live="polite">1 / ${urls.length}</span>`;
  const track = el.querySelector('.gal-track');
  const cur = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(urls.length - 1, i)) * track.clientWidth, behavior: 'smooth' });
  const sync = () => {
    const i = cur();
    el.querySelectorAll('.gal-dots span').forEach((d, k) => d.classList.toggle('on', k === i));
    el.querySelector('.gal-count').textContent = `${i + 1} / ${urls.length}`;
    el.querySelector('.prev').disabled = i === 0;
    el.querySelector('.next').disabled = i === urls.length - 1;
  };
  track.addEventListener('scroll', () => { clearTimeout(track._t); track._t = setTimeout(sync, 60); });
  el.querySelector('.prev').onclick = (e) => { e.stopPropagation(); go(cur() - 1); };
  el.querySelector('.next').onclick = (e) => { e.stopPropagation(); go(cur() + 1); };
  track.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur() - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(cur() + 1); }
  };
  track.onclick = (e) => {
    const s = e.target.closest('.gal-slide');
    if (s) { e.stopPropagation(); openLightbox(urls[+s.dataset.i], `${p.name} (${+s.dataset.i + 1}/${urls.length})`); }
  };
  sync();
}
