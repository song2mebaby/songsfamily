// 가계도 추가 보기: 축약형 (25세 집별로 자녀를 번호 매겨 펼침)
import { state, esc, photoUrl, genBadge } from './core.js';
import { sortPersons } from './tree.js';

const genOf = (p) => p.generation ?? state.byId.get(p.spouse_id)?.generation ?? null;
const avatar = (p, cls = '') => {
  const img = photoUrl(p);
  return img ? `<img class="tv-ph ${cls}" src="${esc(img)}" alt="">` : `<span class="tv-ph tv-av ${cls}" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`;
};

// ---------------- 축약형 ----------------
// 25세 집마다 자녀(아들·딸 함께)를 출생 순서대로 번호 매겨 펼침. 번호는 집마다 1부터.
export function drawTwelve(box) {
  const kids = (p) => state.persons.filter((c) => c.father_id === p.id || c.mother_id === p.id).sort(sortPersons);
  const houses = state.persons.filter((p) => p.generation === 25 && p.gender !== 'F').sort(sortPersons);
  if (!houses.length) { box.innerHTML = '<p class="empty">25세 구성원이 아직 없어요.</p>'; return ''; }
  const root = state.byId.get(houses[0].father_id);
  const rootSp = root && state.byId.get(root.spouse_id);
  const nameBtn = (p, cls = '') => `<button type="button" class="linkish tw-name ${cls}" data-pid="${esc(p.id)}">${esc(p.name)}</button>`;
  let total = 0;

  const houseHtml = houses.map((h) => {
    const ch = kids(h);
    total += ch.length;
    const sp = state.byId.get(h.spouse_id);
    return `<section class="tw-house">
      <header class="tw-house-head">${genBadge(25, 'static')}<span>${nameBtn(h)}${sp ? ` <span class="muted">· ${esc(sp.name)}</span>` : ''} 집</span><span class="muted tw-cnt">자녀 ${ch.length}</span></header>
      <ol class="tw-sons">${ch.map((c, i) => {
        const no = i + 1;
        const sp2 = state.byId.get(c.spouse_id);
        const gk = kids(c);
        return `<li class="tw-son">
          <span class="tw-no" aria-hidden="true">${no}</span>
          ${avatar(c)}
          <div class="tw-son-main"><span class="sr-only">${no}번, </span>${nameBtn(c, 'strong')}
            ${sp2 ? `<span class="muted tw-sp">${esc(sp2.name)}</span>` : ''}
            <span class="tw-kidcount">자녀 ${gk.length}</span>
            ${gk.length ? `<span class="tw-kids">${gk.map((g) => nameBtn(g, 'sm')).join('')}</span>` : ''}
          </div></li>`;
      }).join('') || '<li class="muted tw-empty">등록된 자녀가 없어요.</li>'}</ol>
    </section>`;
  }).join('');

  box.innerHTML = `
    <div class="tw">
      ${root ? `<div class="tw-root">${genBadge(24, 'static')} ${nameBtn(root, 'strong')}${rootSp ? ` <span class="muted">· ${esc(rootSp.name)}</span>` : ''}</div>` : ''}
      <p class="tw-title">25세 ${houses.length}형제 집 · 26세 자녀 <b>${total}명</b></p>
      <div class="tw-houses">${houseHtml}</div>
    </div>`;
  return `25세 집마다 자녀를 출생 순서대로 번호 매겨 펼쳤어요. 이름을 누르면 상세 정보가 열려요.`;
}
