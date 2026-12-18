// 기준 인물 → 대상 인물 한국식 호칭 계산 (순수 함수)
import { KIN_TERMS, KIN_ALT } from './kinship-data.js';

const PARENT = new Set(['f', 'm']);
const CHILD = new Set(['s', 'd', 'c']);
const SPOUSE = new Set(['h', 'w', 'sp']);
const SIB = /^(e|y)?[BZS]$/;

/** persons → 인접 목록 (부모·자녀·배우자) */
// 성별이 비어 있으면 관계로 짐작: 누군가의 아버지 → 남, 어머니 → 여, 배우자가 남/여 → 반대
function inferGender(persons) {
  const fathers = new Set(persons.map((p) => p.father_id).filter(Boolean));
  const mothers = new Set(persons.map((p) => p.mother_id).filter(Boolean));
  const raw = new Map(persons.map((p) => [p.id, p]));
  return persons.map((p) => {
    if (p.gender === 'M' || p.gender === 'F') return p;
    const sg = raw.get(p.spouse_id)?.gender
      || persons.find((x) => x.spouse_id === p.id && (x.gender === 'M' || x.gender === 'F'))?.gender;
    const g = fathers.has(p.id) ? 'M' : mothers.has(p.id) ? 'F' : sg === 'F' ? 'M' : sg === 'M' ? 'F' : null;
    return g ? { ...p, gender: g } : p;
  });
}

export function buildGraph(persons) {
  persons = inferGender(persons);
  const byId = new Map(persons.map((p) => [p.id, p]));
  const adj = new Map(persons.map((p) => [p.id, []]));
  const add = (a, b, t) => adj.has(a) && byId.has(b) && adj.get(a).push([b, t]);
  const childTok = (p) => (p.gender === 'M' ? 's' : p.gender === 'F' ? 'd' : 'c');
  const spouseTok = (p) => (p.gender === 'M' ? 'h' : p.gender === 'F' ? 'w' : 'sp');
  // 탐색 우선순위: 아버지 → 어머니 → 자녀 → 배우자 (혈족 경로 우선)
  for (const p of persons) {
    if (p.father_id) add(p.id, p.father_id, 'f');
    if (p.mother_id) add(p.id, p.mother_id, 'm');
  }
  for (const p of persons) {
    for (const pid of [p.father_id, p.mother_id]) if (pid) add(pid, p.id, childTok(p));
  }
  for (const p of persons) {
    if (p.spouse_id && byId.has(p.spouse_id)) {
      const s = byId.get(p.spouse_id);
      if (!adj.get(p.id).some(([x]) => x === s.id)) add(p.id, s.id, spouseTok(s));
      if (!adj.get(s.id).some(([x]) => x === p.id)) add(s.id, p.id, spouseTok(p));
    }
  }
  return { byId, adj };
}

/** 기준 인물에서 모든 사람까지 최단 경로 (BFS) */
function paths(graph, refId) {
  const prev = new Map([[refId, null]]);
  const q = [refId];
  while (q.length) {
    const cur = q.shift();
    for (const [nx, t] of graph.adj.get(cur) || []) {
      if (prev.has(nx)) continue;
      prev.set(nx, [cur, t]);
      q.push(nx);
    }
  }
  return prev;
}

function rawPath(prev, refId, targetId) {
  if (!prev.has(targetId)) return null;
  const nodes = [targetId];
  const toks = [];
  let cur = targetId;
  while (cur !== refId) {
    const [p, t] = prev.get(cur);
    toks.unshift(t);
    nodes.unshift(p);
    cur = p;
  }
  return { nodes, toks };
}

/** -1: a가 손위, 1: a가 손아래, 0: 알 수 없음 */
function compareAge(a, b) {
  // 둘 다 출생 순서(첫째·둘째…)가 있으면 그것이 먼저
  if (a?.sort_order > 0 && b?.sort_order > 0 && a.sort_order !== b.sort_order) return a.sort_order < b.sort_order ? -1 : 1;
  if (!a?.birth_year || !b?.birth_year) return 0;
  if (a.birth_year !== b.birth_year) return a.birth_year < b.birth_year ? -1 : 1;
  if (a.birth_md && b.birth_md && a.birth_lunar === b.birth_lunar && a.birth_md !== b.birth_md) return a.birth_md < b.birth_md ? -1 : 1;
  // 같은 날 태어난 쌍둥이: 생시로 서열 판단
  if (a.birth_md && a.birth_md === b.birth_md && a.birth_time && b.birth_time && a.birth_time !== b.birth_time) return a.birth_time < b.birth_time ? -1 : 1;
  return 0;
}

/** 부모→자녀 = 형제자매, 부모→배우자 = 다른 부모, 배우자→자녀 = 자녀 로 묶기 */
function collapse({ nodes, toks }, byId) {
  const outT = [];
  const outN = [nodes[0]];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const t2 = toks[i + 1];
    if (PARENT.has(t) && t2 && CHILD.has(t2) && nodes[i + 2] !== nodes[i]) {
      const me = byId.get(nodes[i]);
      const sib = byId.get(nodes[i + 2]);
      const g = sib.gender === 'M' ? 'B' : sib.gender === 'F' ? 'Z' : 'S';
      const age = compareAge(sib, me);
      outT.push((age < 0 ? 'e' : age > 0 ? 'y' : '') + g);
      outN.push(nodes[i + 2]);
      i++;
    } else if (PARENT.has(t) && t2 && SPOUSE.has(t2)) {
      outT.push(t === 'f' ? 'm' : 'f'); // 아버지의 아내 → 어머니
      outN.push(nodes[i + 2]);
      i++;
    } else if (SPOUSE.has(t) && t2 && CHILD.has(t2)) {
      outT.push(t2); // 배우자의 자녀 → 자녀
      outN.push(nodes[i + 2]);
      i++;
    } else {
      outT.push(t);
      outN.push(nodes[i + 1]);
    }
  }
  return { nodes: outN, toks: outT };
}

// ---------- 낱말 ----------
function sibWord(egoG, tgtG, age) {
  if (age < 0) {
    if (tgtG === 'M') return egoG === 'F' ? '오빠' : egoG === 'M' ? '형' : '형/오빠';
    if (tgtG === 'F') return egoG === 'F' ? '언니' : egoG === 'M' ? '누나' : '누나/언니';
  }
  if (age > 0) return '동생';
  return '';
}
function tokWord(tok, fromP, toP) {
  if (SIB.test(tok)) {
    const age = tok[0] === 'e' ? -1 : tok[0] === 'y' ? 1 : 0;
    return sibWord(fromP?.gender, toP?.gender, age) || (tok.endsWith('B') ? '남자 형제' : tok.endsWith('Z') ? '여자 형제' : '형제자매');
  }
  return { f: '아버지', m: '어머니', h: '남편', w: '아내', sp: '배우자', s: '아들', d: '딸', c: '자녀' }[tok];
}
const gw = (p, male, female, neutral) => (p?.gender === 'M' ? male : p?.gender === 'F' ? female : neutral);

/** 관계 설명 줄이기: 아버지의 아버지 → 할아버지, 아버지의 아버지의 아버지 → 증조할아버지,
 *  아들의 아들 → 손자. 윗대는 (아버지|어머니) + 아버지… + (어머니) 묶음만 줄임:
 *  어머니로 시작하면 외-, 아버지의 어머니의 아버지처럼 중간에 어머니가 끼면 끊어서 '할머니의 아버지'. */
const LEVEL = (n) => (n === 2 ? '' : n === 3 ? '증조' : n === 4 ? '고조' : `${n}대조`);
const DOWN = (n) => (n === 2 ? '' : n === 3 ? '증' : n === 4 ? '고' : `${n}대 `);
export function shortDesc(toks, words) {
  const out = [];
  for (let i = 0; i < toks.length;) {
    const t = toks[i];
    if (t === 'f' || t === 'm') {
      let j = i + 1;
      while (toks[j] === 'f') j++;
      if (toks[j] === 'm') j++;
      const n = j - i;
      if (n >= 2) {
        const last = toks[j - 1] === 'f' ? '할아버지' : '할머니';
        out.push(`${t === 'm' ? '외' : ''}${LEVEL(n)}${n === 2 ? last : last}`);
        i = j;
        continue;
      }
    }
    if (t === 's' || t === 'd' || t === 'c') {
      let j = i + 1;
      while (['s', 'd', 'c'].includes(toks[j])) j++;
      const n = j - i;
      if (n >= 2) {
        const last = { s: '손자', d: '손녀', c: '손주' }[toks[j - 1]];
        out.push(`${t === 'd' ? '외' : ''}${DOWN(n)}${last}`);
        i = j;
        continue;
      }
    }
    out.push(words[i]);
    i++;
  }
  return out;
}

/** 다른 이름(한자 명칭): 나이 표시를 빼고, s/d 그대로 → 자녀를 c 로 묶어 차례로 찾음 */
export function altName(toks, egoG) {
  const noAge = toks.map((t) => t.replace(/^[ey]([BZ])$/, '$1'));
  const asC = noAge.map((t) => (t === 's' || t === 'd' ? 'c' : t));
  // 마지막 자녀만 s/d 로 두고 나머지 c
  const lastSD = asC.map((t, i) => (i === asC.length - 1 ? noAge[i] : t));
  // 중간 자녀는 s/d 그대로, 마지막만 c
  for (const k of [toks.join('.'), noAge.join('.'), lastSD.join('.'), asC.join('.')]) {
    const v = KIN_ALT[`${egoG}|${k}`] ?? KIN_ALT[k];
    if (v) return v;
  }
  // 배우자 쪽: 배우자 기준 명칭 앞에 시(媤)·처(妻)
  if ((toks[0] === 'h' || toks[0] === 'w') && toks.length > 1 && !(toks.length === 3 && /^[hw]$/.test(toks[2]))) {
    const base = altName(toks.slice(1), toks[0] === 'h' ? 'M' : 'F');
    const [k, h] = toks[0] === 'h' ? ['시', '媤'] : ['처', '妻'];
    if (base) return base.split(' · ').map((x) => x.replace(/^(.+)\((.+)\)$/, `${k}$1(${h}$2)`)).join(' · ');
  }
  return '';
}

function lookup(key, egoG) {
  const tryKey = (k) => KIN_TERMS[`${egoG}|${k}`] ?? KIN_TERMS[k];
  let v = tryKey(key);
  if (v == null) v = tryKey(key.replace(/\b[ey]([BZ])\b/g, '$1')); // 나이 미상 일반형
  if (v == null) return null;
  return Array.isArray(v) ? { term: v[0], call: v[1] } : { term: v, call: v };
}

/** 규칙으로 만든 호칭(사촌 형, 5촌 아저씨, 육촌 동생 …)을 실제로 부를 때 하는 말 */
function ruleCall(t) {
  if (!t) return '';
  if (/형수·제수$/.test(t)) return '형수님 / 제수씨 (나이에 따라)';
  if (/매형·매제$/.test(t)) return '매형 / 매제 (나이에 따라)';
  if (/형부·제부$/.test(t)) return '형부 / 제부 (나이에 따라)';
  if (/ 형제$/.test(t)) return '형 / 동생 이름 (나이에 따라)';
  if (/ 자매$/.test(t)) return '누나·언니 / 동생 이름 (나이에 따라)';
  if (/ 형제자매$/.test(t)) return '나이에 따라 형·누나 / 동생 이름';
  if (/(형수)$/.test(t)) return '형수님 / 아주머님';
  if (/ 매형$/.test(t)) return '매형';
  if (/ 형부$/.test(t)) return '형부';
  if (/ 올케$/.test(t)) return '언니 / 새언니';
  if (/(형|오빠|누나|언니)$/.test(t)) { const w = t.match(/(형|오빠|누나|언니)$/)[1]; return w === '형' ? '형 / 형님' : w === '누나' ? '누나 / 누님' : w; }
  if (/동생$/.test(t)) return '이름';
  if (/아저씨$/.test(t)) return '아저씨';
  if (/아주머니$/.test(t)) return '아주머니';
  if (/어른$/.test(t)) return '아저씨 / 아주머니';
  if (/며느리$/.test(t)) return '이름 / 새아가';
  if (/사위$/.test(t)) return '이름 / ○ 서방';
  if (/(조카|조카딸|손자|손녀|손주|아들|딸|자녀|후손)$/.test(t)) return '이름';
  if (/할아버지$/.test(t)) return '할아버지';
  if (/할머니$/.test(t)) return '할머니';
  return '';
}

/** 혈족 경로 모양: 위로 up, 형제 sib(0/1), 아래로 down */
function bloodShape(toks) {
  let i = 0, up = 0, sib = 0, down = 0;
  while (i < toks.length && PARENT.has(toks[i])) { up++; i++; }
  if (i < toks.length && SIB.test(toks[i])) { sib = 1; i++; }
  while (i < toks.length && CHILD.has(toks[i])) { down++; i++; }
  return i === toks.length ? { up, sib, down } : null;
}
const ancestorWord = (n) => (n === 1 ? '' : n === 2 ? '' : n === 3 ? '증조' : n === 4 ? '고조' : `${n}대조 `);

/** 규칙 기반 혈족 호칭 */
function bloodTerm(toks, ego, tgt) {
  const sh = bloodShape(toks);
  if (!sh) return null;
  const { up, sib, down } = sh;
  const chon = up + down + 2 * sib;
  const outer = toks[0] === 'm'; // 외가
  if (!sib && !down) { // 조상
    if (up === 1) return gw(tgt, '아버지', '어머니', '부모');
    const base = up === 2 ? gw(tgt, '할아버지', '할머니', '조부모') : ancestorWord(up) + gw(tgt, '할아버지', '할머니', '조부모');
    return (outer ? '외' : '') + base;
  }
  if (!sib && !up) { // 자손
    const outerD = toks[0] === 'd';
    const names = [null, gw(tgt, '아들', '딸', '자녀'), gw(tgt, '손자', '손녀', '손주'), gw(tgt, '증손자', '증손녀', '증손주'), gw(tgt, '고손자', '고손녀', '고손주')];
    const w = names[down] || `${down}대손`;
    return (outerD && down >= 2 ? '외' : '') + w;
  }
  if (!sib) return null;
  const gen = down - up;
  if (gen === 0) { // 같은 항렬
    if (up === 0) return null; // 형제자매는 표에서
    let prefix;
    if (up === 1) {
      const side = toks[0];
      const s = toks[1].slice(-1);
      prefix = side === 'f' ? (s === 'Z' ? '고종사촌' : '사촌') : (s === 'Z' ? '이종사촌' : '외사촌');
    } else {
      prefix = (outer ? '외' : '') + (up === 2 ? '육촌' : up === 3 ? '팔촌' : `${chon}촌`);
    }
    const w = sibWord(ego?.gender, tgt?.gender, compareAge(tgt, ego));
    // 생년·출생 순서가 없어 손위·손아래를 모르면 '육촌 형제 / 육촌 자매'
    return `${prefix} ${w || gw(tgt, '형제', '자매', '형제자매')}`;
  }
  if (gen < 0) { // 윗항렬
    const g = -gen;
    if (g === 1) return `${chon}촌 ${gw(tgt, '아저씨', '아주머니', '어른')}`;
    if (g === 2) return `${chon}촌 ${gw(tgt, '할아버지', '할머니', '조부모')}`;
    return `${chon}촌 ${ancestorWord(g)}${gw(tgt, '할아버지', '할머니', '조부모')}`;
  }
  // 아랫항렬
  if (gen === 1) return up === 0 ? gw(tgt, '조카', '조카딸', '조카') : `${chon}촌 조카`;
  if (gen === 2) return up === 0 ? gw(tgt, '종손자', '종손녀', '종손주') : `${chon}촌 ${gw(tgt, '손자', '손녀', '손주')}`;
  return `${chon}촌 후손`;
}

function chonOf(toks) {
  if (toks.some((t) => SPOUSE.has(t))) return null; // 인척·배우자
  return toks.reduce((n, t) => n + (SIB.test(t) ? 2 : 1), 0);
}

/**
 * 기준 → 대상 호칭
 * @returns {{term, call, chon, desc, side} | null}
 */
export function kinTerm(graph, prev, refId, targetId) {
  const { byId } = graph;
  if (refId === targetId) return { term: '본인', call: '', chon: 0, desc: '기준 인물', side: 'self' };
  const raw = rawPath(prev, refId, targetId);
  if (!raw) return null;
  const { nodes, toks } = collapse(raw, byId);
  const ego = byId.get(refId);
  const tgt = byId.get(targetId);
  const egoG = ego?.gender || (toks[0] === 'w' ? 'M' : toks[0] === 'h' ? 'F' : '');
  const key = toks.join('.');
  const desc = shortDesc(toks, toks.map((t, i) => tokWord(t, byId.get(nodes[i]), byId.get(nodes[i + 1])))).join('의 ');
  const chon = chonOf(toks);
  const side = toks[0] === 'm' ? '외가' : SPOUSE.has(toks[0]) ? (egoG === 'F' ? '시가' : egoG === 'M' ? '처가' : '배우자 쪽') : '친가';

  let r = lookup(key, egoG);
  if (!r) {
    const b = bloodTerm(toks, ego, tgt);
    if (b) r = { term: b, call: ruleCall(b) || b };
  }
  if (!r && SPOUSE.has(toks[toks.length - 1]) && toks.length > 1) {
    // 혈족의 배우자: 사촌형의 아내 → '사촌 형수' 등
    const baseToks = toks.slice(0, -1);
    const base = lookup(baseToks.join('.'), egoG)?.term || bloodTerm(baseToks, ego, byId.get(nodes[nodes.length - 2]));
    if (base) {
      const sp = toks[toks.length - 1];
      const t = / 형제$/.test(base) && sp === 'w' ? base.replace(/형제$/, egoG === 'F' ? '올케' : '형수·제수')
        : / 자매$/.test(base) && sp === 'h' ? base.replace(/자매$/, egoG === 'F' ? '형부·제부' : '매형·매제')
        : /(형|오빠)$/.test(base) && sp === 'w' ? base.replace(/(형|오빠)$/, (m) => (m === '형' ? ' 형수' : ' 올케'))
        : /(누나|언니)$/.test(base) && sp === 'h' ? base.replace(/(누나|언니)$/, (m) => (m === '누나' ? ' 매형' : ' 형부'))
        : /아저씨$/.test(base) && sp === 'w' ? base.replace(/아저씨$/, '아주머니')
        : /할아버지$/.test(base) && sp === 'w' ? base.replace(/할아버지$/, '할머니')
        : /조카$/.test(base) && sp === 'w' ? base + '며느리'
        : /조카딸$/.test(base) && sp === 'h' ? base.replace(/딸$/, '사위')
        : /조카$/.test(base) && sp === 'h' ? base + '사위'
        : /(손자|손녀|손주)$/.test(base) && sp === 'w' ? base.replace(/(손자|손녀|손주)$/, '손주며느리')
        : /(손자|손녀|손주)$/.test(base) && sp === 'h' ? base.replace(/(손자|손녀|손주)$/, '손주사위')
        : `${base}의 ${sp === 'h' ? '남편' : sp === 'w' ? '아내' : '배우자'}`;
      r = { term: t, call: ruleCall(t) || t };
    }
  }
  if (!r && SPOUSE.has(toks[0]) && toks.length > 1) {
    // 배우자 쪽 친척: 배우자 기준 호칭 앞에 '남편의/아내의'
    const spouse = byId.get(nodes[1]);
    const subPrev = paths(graph, spouse.id);
    const sub = kinTerm(graph, subPrev, spouse.id, targetId);
    if (sub && sub.side !== 'self') {
      // 배우자의 윗항렬 혈족은 '시-'/'처-' (시증조할아버지, 처당숙), 그 외는 '남편의 ○○'
      const sh = bloodShape(toks.slice(1));
      const elder = sh && sh.up > sh.down;
      const pre = egoG === 'F' ? '시' : egoG === 'M' ? '처' : '';
      const t = elder && pre ? pre + sub.term.replace(/^\d+촌 /, '') : `${tokWord(toks[0])}의 ${sub.term}`;
      // 배우자 쪽 윗어른은 배우자가 부르는 말에 '-님' (시당숙 → 아저씨 → 아저씨, 시큰할아버지 → 할아버님)
      const honor = (w) => w.replace(/할아버지$/, '할아버님').replace(/할머니$/, '할머님')
        .replace(/(?<!할)아버지$/, '아버님').replace(/어머니$/, '어머님');
      let c = elder ? honor((sub.call || sub.term).split(' / ')[0]) : '';
      // 배우자의 같은 항렬(사촌·육촌 형제): 배우자 형제에게 쓰는 말을 따름
      if (!elder && sh && sh.up === sh.down) {
        const tg = tgt?.gender, older = /(형|오빠|누나|언니)$/.test(sub.term), younger = /동생$/.test(sub.term);
        if (egoG === 'F') c = older ? (tg === 'F' ? '형님' : '아주버님') : younger ? (tg === 'F' ? '아가씨 / ○○ 씨' : '도련님 / ○○ 씨') : '';
        if (egoG === 'M') c = older ? (tg === 'F' ? '처형' : '형님 / 처남') : younger ? (tg === 'F' ? '처제' : '처남 / 이름') : '';
      }
      if (!c && !elder) c = sub.call || '';
      r = { term: t, call: c || t };
    }
  }
  if (!r) r = { term: desc, call: '' };
  let alt = altName(toks, egoG);
  return { term: r.term, call: r.call === r.term ? '' : r.call, alt, chon, desc, side };
}

/** 기준 인물 기준 전체 호칭 표 */
export function kinTable(persons, refId) {
  const graph = buildGraph(persons);
  if (!graph.byId.has(refId)) return new Map();
  const prev = paths(graph, refId);
  const out = new Map();
  for (const p of persons) {
    const k = kinTerm(graph, prev, refId, p.id);
    if (k) out.set(p.id, k);
  }
  return out;
}
