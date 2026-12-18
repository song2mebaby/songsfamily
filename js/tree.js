// 가계도 트리 구성 (순수 함수, DOM 없음)

const yearOf = (y) => y || 9999;

// 형제 순서: 둘 다 '출생 순서'(첫째·둘째…)가 있으면 그것으로, 없으면 생일순
export function sortPersons(a, b) {
  if (a.sort_order > 0 && b.sort_order > 0 && a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return (
    yearOf(a.birth_year) - yearOf(b.birth_year) ||
    String(a.birth_md || '99-99').localeCompare(String(b.birth_md || '99-99')) ||
    String(a.birth_time || '99:99').localeCompare(String(b.birth_time || '99:99')) ||
    (a.sort_order || 0) - (b.sort_order || 0) ||
    String(a.name).localeCompare(String(b.name), 'ko')
  );
}

/**
 * persons 배열 → [{ person, spouse, children: [...] }] 형태의 숲(forest)
 * - 부부는 한 노드로 묶음 (남성이 왼쪽)
 * - 부모가 없는 사람 중, 배우자도 부모가 없는 경우만 최상위
 */
export function buildForest(persons, second = new Map()) {
  // second: 남편 id → [계배] (23세만 예외로 두 번째 부인)
  const secondIds = new Set([...second.values()].flat().map((w) => w.id));
  const byId = new Map(persons.map((p) => [p.id, p]));
  const childrenOf = new Map();
  for (const p of persons) {
    for (const pid of [p.father_id, p.mother_id]) {
      if (pid && byId.has(pid)) {
        if (!childrenOf.has(pid)) childrenOf.set(pid, []);
        const list = childrenOf.get(pid);
        if (!list.includes(p)) list.push(p);
      }
    }
  }
  const hasParents = (p) =>
    !!p && ((p.father_id && byId.has(p.father_id)) || (p.mother_id && byId.has(p.mother_id)));
  const spouseOf = (p) => (p.spouse_id && byId.get(p.spouse_id)) || null;

  const visited = new Set();

  function node(p) {
    let spouse = spouseOf(p);
    if (spouse && visited.has(spouse.id)) spouse = null;
    let primary = p;
    // 부모가 트리에 없는 쪽끼리라면 남성을 왼쪽에
    if (spouse && !hasParents(p) && !hasParents(spouse) && p.gender === 'F' && spouse.gender === 'M') {
      primary = spouse;
      spouse = p;
    }
    visited.add(primary.id);
    if (spouse) visited.add(spouse.id);
    const spouse2 = (second.get(primary.id) || []).filter((w) => !visited.has(w.id));
    spouse2.forEach((w) => visited.add(w.id));

    const kids = [
      ...(childrenOf.get(primary.id) || []),
      ...(spouse ? childrenOf.get(spouse.id) || [] : []),
      ...spouse2.flatMap((w) => childrenOf.get(w.id) || []),
    ]
      .filter((k, i, arr) => arr.indexOf(k) === i)
      .filter((k) => !visited.has(k.id))
      .sort(sortPersons);

    const children = [];
    for (const k of kids) if (!visited.has(k.id)) children.push(node(k));
    return { person: primary, spouse, spouse2, children };
  }

  const forest = [];
  const roots = persons
    .filter((p) => !secondIds.has(p.id) && !hasParents(p) && !hasParents(spouseOf(p)))
    .sort(sortPersons);
  for (const r of roots) if (!visited.has(r.id)) forest.push(node(r));
  // 순환 등으로 빠진 사람 보정
  for (const p of [...persons].sort(sortPersons)) if (!visited.has(p.id) && !secondIds.has(p.id)) forest.push(node(p));
  return forest;
}

