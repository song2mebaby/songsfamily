// 가계도 추가 보기: 축약형 (25세 가족별로 자녀를 번호 매겨 펼침)
import { state, esc, photoUrl, genBadge } from './core.js';
import { sortPersons } from './tree.js';

const genOf = (p) => p.generation ?? state.byId.get(p.spouse_id)?.generation ?? null;
const avatar = (p, cls = '') => {
  const img = photoUrl(p);
  return img ? `<img class="tv-ph ${cls}" src="${esc(img)}" alt="">` : `<span class="tv-ph tv-av ${cls}" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`;
};

// ---------------- 축약형 ----------------
// 25세 가족마다 자녀(아들·딸 함께)를 번호 매겨 펼침. 번호는 가족마다 1부터, 출생 순서(첫째·둘째…) 우선.
export function drawTwelve(box) {
  const kids = (p) => state.persons.filter((c) => c.father_id === p.id || c.mother_id === p.id).sort(sortPersons);
  // 번호: '출생 순서'(첫째=1, 둘째=2…)가 있으면 그 번호를 먼저 쓰고,
  // 없는 자녀는 비어 있는 번호를 생일순으로 채움. 목록도 번호순.
  const numbered = (list) => {
    const used = new Set(list.filter((c) => c.sort_order > 0).map((c) => c.sort_order));
    let next = 1;
    const out = list.map((c) => {
      if (c.sort_order > 0) return { c, no: c.sort_order };
      while (used.has(next)) next += 1;
      used.add(next);
      return { c, no: next };
    });
    return out.sort((a, b) => a.no - b.no || sortPersons(a.c, b.c));
  };
  const houses = state.persons.filter((p) => p.generation === 25 && p.gender !== 'F').sort(sortPersons);
  if (!houses.length) { box.innerHTML = '<p class="empty">25세 구성원이 아직 없어요.</p>'; return ''; }
  const root = state.byId.get(houses[0].father_id);
  const rootSp = root && state.byId.get(root.spouse_id);
  // 24세 윗대(23세)도 함께 표시: 24세의 아버지, 없으면 23세 남성 구성원
  const top = (root && state.byId.get(root.father_id))
    || state.persons.filter((p) => p.generation === 23 && p.gender !== 'F').sort(sortPersons)[0];
  const topSp = top && state.byId.get(top.spouse_id);
  const topSp2 = (top && state.secondWives?.get(top.id)) || [];
  const nameBtn = (p, cls = '') => `<button type="button" class="linkish tw-name ${cls}" data-pid="${esc(p.id)}">${esc(p.name)}</button>`;
  let total = 0;

  const houseHtml = houses.map((h) => {
    const ch = kids(h);
    total += ch.length;
    const sp = state.byId.get(h.spouse_id);
    return `<section class="tw-house">
      <header class="tw-house-head">${genBadge(25, 'static')}<span>${nameBtn(h)}${sp ? ` <span class="muted">· ${esc(sp.name)}</span>` : ''} 가족</span><span class="muted tw-cnt">자녀 ${ch.length}</span></header>
      <ol class="tw-sons">${numbered(ch).map(({ c, no }) => {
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
      ${top ? `<div class="tw-root">${genBadge(23, 'static')} ${nameBtn(top, 'strong')}${topSp ? ` <span class="muted">· ${esc(topSp.name)}</span>` : ''}${topSp2.map((w) => ` <span class="muted">· 계배 ${esc(w.name)}</span>`).join('')}</div>` : ''}
      ${root ? `<div class="tw-root">${genBadge(24, 'static')} ${nameBtn(root, 'strong')}${rootSp ? ` <span class="muted">· ${esc(rootSp.name)}</span>` : ''}</div>` : ''}
      <p class="tw-title">25세 ${houses.length}형제 가족 · 26세 자녀 <b>${total}명</b></p>
      <div class="tw-houses">${houseHtml}</div>
    </div>`;
  return `25세 가족마다 자녀를 번호 매겨 펼쳤어요. 번호는 출생 순서(첫째·둘째…)를 먼저 따라요. 이름을 누르면 상세 정보가 열려요.`;
}
