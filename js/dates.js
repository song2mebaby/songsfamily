// 날짜·음력·나이 (순수 함수)
// ---------- 날짜 ----------
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const fmtDate = (s) => {
  if (!s) return '';
  const d = new Date(s);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
};
export const fmtDateTime = (s) => {
  if (!s) return '';
  const d = new Date(s);
  return `${fmtDate(s)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const fmtMD = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
export const dday = (d) => {
  const n = Math.round((d - today()) / 86400000);
  return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;
};

// ---------- 음력 → 양력 (브라우저 내장 한국 음력 달력 사용) ----------
const lunarCache = new Map();
function lunarYearMap(ly) {
  if (lunarCache.has(ly)) return lunarCache.get(ly);
  const map = new Map();
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-dangi', { year: 'numeric', month: 'numeric', day: 'numeric' });
    const d = new Date(ly, 0, 15);
    const end = new Date(ly + 1, 2, 1);
    for (; d < end; d.setDate(d.getDate() + 1)) {
      const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
      const y = parseInt(parts.relatedYear || parts.year, 10);
      if (y !== ly || /bis|L/i.test(parts.month)) continue; // 윤달 제외
      map.set(`${pad(parts.month)}-${pad(parts.day)}`, new Date(d));
    }
  } catch { /* 음력 미지원 브라우저 */ }
  lunarCache.set(ly, map);
  return map;
}
export function lunarToSolar(ly, md) {
  const map = lunarYearMap(ly);
  if (map.has(md)) return map.get(md);
  if (md.endsWith('-30')) return map.get(md.slice(0, 3) + '29') || null; // 30일 없는 달은 29일
  return null;
}

/** 다가오는 기념일 날짜 (오늘 포함) */
export function nextOccurrence(md, lunar) {
  if (!md) return null;
  const t = today();
  const y = t.getFullYear();
  const [m, d] = md.split('-').map(Number);
  const cands = [];
  for (const yy of [y - 1, y, y + 1]) {
    let dt;
    if (lunar) dt = lunarToSolar(yy, md);
    else {
      dt = new Date(yy, m - 1, d);
      if (dt.getMonth() !== m - 1) dt = new Date(yy, m - 1, 28); // 2/29 → 2/28
    }
    if (dt && dt >= t) cands.push(dt);
  }
  cands.sort((a, b) => a - b);
  return cands[0] || null;
}

// ---------- 나이 표시 ----------
export function ageText(p) {
  if (p.age == null) return '';
  // 월일을 모르면 연도 차이로 계산 (범위 표기 없이 한 숫자로)
  const a = `만 ${p.age}세`;
  return p.is_deceased ? `향년 ${a}` : a;
}
export function yearsText(p) {
  const b = p.birth_year ? `${p.birth_year}` : '';
  if (p.is_deceased) return `${b || '?'} ~ ${p.death_year || '?'}`;
  return b ? `${b} ~` : '';
}


// ---------- 디데이 ----------
/** 연도+월일(+음력) → 양력 Date. 하나라도 없으면 null */
export function solarDate(year, md, lunar) {
  if (!year || !md) return null;
  if (lunar) return lunarToSolar(year, md);
  const [m, d] = md.split('-').map(Number);
  const dt = new Date(year, m - 1, d);
  return dt.getMonth() === m - 1 ? dt : null;
}
const DAY = 86400000;
const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
/** 시작일을 1일째로 센 오늘의 날수 */
export const dayCount = (start) => Math.floor((utc(today()) - utc(start)) / DAY) + 1;
/** 다음 1000일 단위 기념일 */
export function nextMilestone(start) {
  const n = dayCount(start);
  const m = Math.ceil(n / 1000) * 1000 || 1000;
  const d = new Date(start);
  d.setDate(d.getDate() + m - 1);
  return { days: m, date: d };
}
