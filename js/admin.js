import { sb, state, $, esc, uid, toast, fmtDateTime, fmtDate, ymd, confirmBox, openModal, closeModal, isSuper } from './core.js';
import { renderRoster, confirmSensitive } from './roster.js';
import { maskEmail, secretVal } from './secret.js';
import { CONSENT_VERSION } from './consent.js';
import { fieldLabel } from './family.js';
import { sortPersons } from './tree.js';
import { renderStyleguide } from './styleguide.js';

const TABS = [
  ['members', '가입자'],
  ['roster', '구성원 명단'],
  ['stats', '통계'],
  ['access', '접속 로그'],
  ['changes', '변경 로그'],
  ['links', '짧은 링크'],
  ['backup', '백업'],
  ['design', '디자인 시스템'],
];
const TABLE_LABEL = { persons: '구성원', profiles: '계정', notices: '공지', issues: '논의', polls: '설문', edit_grants: '임시 권한' };

export async function renderAdmin(view, tab = 'members') {
  view.innerHTML = `
    <div class="page-head"><h2>관리</h2></div>
    <nav class="subtabs" aria-label="관리 메뉴">
      ${TABS.map(([k, l]) => `<a href="#/admin/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}
    </nav>
    <div id="adminBody"><p class="muted">불러오는 중…</p></div>`;
  const body = $('#adminBody');
  if (tab === 'members') return members(body);
  if (tab === 'roster') return renderRoster(body);
  if (tab === 'stats') return stats(body);
  if (tab === 'access') return accessLogs(body);
  if (tab === 'changes') return changeLogs(body);
  if (tab === 'links') return shortLinks(body);
  if (tab === 'backup') return backup(body);
  if (tab === 'design') return renderStyleguide(body);
}

// ---------- 가입자 ----------
async function members(body) {
  const [{ data, error }, { data: grants }] = await Promise.all([
    sb.from('profiles').select('*').order('created_at', { ascending: false }),
    sb.from('edit_grants').select('*').is('revoked_at', null).gt('expires_at', new Date().toISOString()),
  ]);
  if (error) return (body.innerHTML = `<p class="msg">${esc(error.message)}</p>`);
  const activeGrant = (u) => (grants || []).filter((g) => g.user_id === u.id).sort((a, b) => b.expires_at.localeCompare(a.expires_at))[0];
  const grantCell = (u) => {
    if (u.role === 'admin' || u.role === 'superadmin') return '<span class="muted small">전체 권한</span>';
    if (u.status !== 'approved') return '<span class="muted small">승인 후 가능</span>';
    if (!u.person_id) return '<span class="muted small">가계도 연결 후 가능</span>';
    const g = activeGrant(u);
    if (g) {
      const left = Math.ceil((new Date(g.expires_at) - new Date()) / 86400000);
      return `<span class="tag ok">~${esc(fmtDate(g.expires_at))} (${left}일)</span>
        <button type="button" class="btn sm" data-grant="extend">30일 연장</button>
        <button type="button" class="btn sm ghost" data-grant="revoke" data-gid="${esc(g.id)}">해제</button>`;
    }
    return `<button type="button" class="btn sm" data-grant="give">30일 부여</button>`;
  };
  const ST = { pending: '대기', approved: '승인', rejected: '거절' };
  const pLabel = (p) => `${esc(p.name)}${p.generation ? ` <span class="muted small">${p.generation}세</span>` : ''}${p.birth_year ? ` <span class="muted small">${p.birth_year}</span>` : ''}`;
  const linkCell = (u) => {
    const p = state.byId.get(u.person_id);
    return `<span class="link-who">${p ? pLabel(p) : '<span class="muted">연결 안 됨</span>'}</span>
      <button type="button" class="btn sm" data-pick-person aria-label="${esc(u.display_name || '가입자')}의 가계도 속 본인 ${p ? '변경' : '찾기'}">${p ? '변경' : '찾기'}</button>`;
  };
  body.innerHTML = `
    <p class="meta">${isSuper() ? '슈퍼관리자로 보고 있어요. 탈퇴 처리와 슈퍼관리자 지정은 슈퍼관리자만 할 수 있어요.' : '탈퇴 처리는 슈퍼관리자만 할 수 있어요.'}</p>
    <div class="table-wrap"><table>
      <caption class="sr-only">가입자 목록</caption>
      <thead><tr><th scope="col">이름</th><th scope="col">가입자 ID</th><th scope="col">상태</th><th scope="col">약관 동의</th><th scope="col">권한</th><th scope="col">가계도 속 본인</th><th scope="col">임시 편집 권한 <span class="muted small">(형제·하위 자손)</span></th><th scope="col">처리</th></tr></thead>
      <tbody>${data.map((u) => {
        const self = u.id === uid();
        return `<tr data-uid="${esc(u.id)}">
          <td>${esc(u.display_name || '—')}<br><small class="muted">가입 ${esc(fmtDateTime(u.created_at))}</small>
            ${u.join_reason ? `<p class="join-reason"><span class="sr-only">가입 신청 메모: </span>${esc(u.join_reason)}</p>` : '<p class="join-reason muted">메모 없음</p>'}</td>
          <td class="uid-cell"><span class="tag">${u.provider === 'kakao' ? '카카오' : '이메일'}</span> <span class="login-id">${u.email ? secretVal('로그인 이메일', maskEmail(u.email), esc(u.email)) : '—'}</span></td>
          <td class="st-${esc(u.status)}">${ST[u.status]}</td>
          <td class="consent-cell">${u.terms_agreed_at
            ? `<span class="tag ${u.consent_version === CONSENT_VERSION ? 'ok' : ''}" title="이용약관·개인정보 수집·이용·만 14세 이상">✓ 동의 v${esc(u.consent_version || '')}</span><br><small class="muted">${esc(fmtDateTime(u.terms_agreed_at))}</small>${u.consent_version !== CONSENT_VERSION ? '<br><small class="st-pending">새 약관 동의 필요</small>' : ''}`
            : '<span class="tag">미동의</span><br><small class="muted">다음 로그인 때 동의</small>'}</td>
          <td>${u.role === 'superadmin' && !isSuper() ? '<span class="tag role-super">슈퍼관리자</span>' : `<label class="sr-only" for="r-${esc(u.id)}">권한</label>
            <select id="r-${esc(u.id)}" data-f="role" ${self ? 'disabled' : ''}>
              <option value="member" ${u.role === 'member' ? 'selected' : ''}>구성원</option>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>관리자</option>
              ${isSuper() ? `<option value="superadmin" ${u.role === 'superadmin' ? 'selected' : ''}>슈퍼관리자</option>` : ''}</select>`}</td>
          <td class="link-cell">${linkCell(u)}</td>
          <td class="grant-cell">${grantCell(u)}</td>
          <td class="nowrap">
            ${u.status !== 'approved' ? `<button type="button" class="btn sm primary" data-st="approved">승인</button>` : ''}
            ${u.status !== 'rejected' && !self && u.role !== 'superadmin' ? `<button type="button" class="btn sm danger" data-st="rejected">거절</button>` : ''}
            ${u.provider !== 'kakao' && u.email ? `<button type="button" class="btn sm" data-temp-pw>임시 비밀번호</button>` : ''}
            ${!self && isSuper() && u.role !== 'superadmin' ? `<button type="button" class="btn sm danger ghost" data-withdraw>탈퇴 처리</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody></table></div>`;

  const upd = async (id, patch) => {
    const { error: e } = await sb.from('profiles').update(patch).eq('id', id);
    if (e) return toast(e.message, true);
    toast('저장했어요');
    if (id === uid()) Object.assign(state.profile, patch);
    document.dispatchEvent(new Event('pending-changed'));
    members(body);
  };
  // 가계도 속 본인: 이름으로 검색해서 고르기
  const pickPerson = (u) => {
    const linked = new Map(data.filter((x) => x.person_id && x.id !== u.id).map((x) => [x.person_id, x.display_name || x.email]));
    const m = openModal(`
      <h2>가계도 속 본인 찾기</h2>
      <p class="muted">${esc(u.display_name || '')} ${u.email ? `· ${esc(u.email)}` : ''}</p>
      <label class="search">이름 검색 <input type="search" id="ppQ" placeholder="이름 일부를 입력" value="${esc(u.display_name || '')}" autocomplete="off"></label>
      <ul class="claim-list" id="ppList" role="list"></ul>
      <div class="actions">
        ${u.person_id ? '<button type="button" class="btn danger" data-unlink>연결 해제</button>' : ''}
        <button type="button" class="btn ghost" data-x>닫기</button>
      </div>`);
    const draw = () => {
      const q = m.querySelector('#ppQ').value.trim();
      const rows = [...state.persons].filter((p) => !q || p.name.includes(q)).sort(sortPersons).slice(0, 50);
      m.querySelector('#ppList').innerHTML = rows.length ? rows.map((p) => {
        const other = linked.get(p.id);
        const cur = p.id === u.person_id;
        return `<li><span>${pLabel(p)}${cur ? ' <span class="tag ok">현재 연결</span>' : ''}${other ? ` <span class="tag">${esc(other)} 님과 연결됨</span>` : ''}</span>
          ${cur || other ? '' : `<button type="button" class="btn sm primary" data-pp="${esc(p.id)}">이 사람으로 연결</button>`}</li>`;
      }).join('') : '<li class="muted">찾는 이름이 없어요. 가계도에 먼저 등록해 주세요.</li>';
    };
    m.querySelector('#ppQ').oninput = draw;
    draw();
    m.querySelector('#ppQ').focus();
    m.onclick = (e) => {
      if (e.target.closest('[data-x]')) return closeModal();
      if (e.target.closest('[data-unlink]')) { closeModal(); return upd(u.id, { person_id: null }); }
      const b = e.target.closest('[data-pp]');
      if (b) { closeModal(); upd(u.id, { person_id: b.dataset.pp }); }
    };
  };

  // 임시 비밀번호 발급: 화면에 보여주고 복사 가능, 원하면 재설정 안내 메일도
  const tempPw = (u) => {
    const m = openModal(`
      <h2>임시 비밀번호 발급</h2>
      <p><strong>${esc(u.display_name || '')}</strong> · ${esc(u.email)}</p>
      <ul class="dots small">
        <li>지금 쓰는 비밀번호는 바로 못 쓰게 되고, 임시 비밀번호로 바뀌어요.</li>
        <li>임시 비밀번호로 로그인하면 <strong>새 비밀번호를 정하는 창</strong>이 바로 떠요.</li>
      </ul>
      <label class="check"><input type="checkbox" id="tpMail" checked> 가입 이메일로 비밀번호 재설정 안내 메일도 보내기</label>
      <p class="muted small">메일이 안 갈 수도 있으니, 발급된 임시 비밀번호를 복사해서 카톡·문자로 직접 전해 주세요.</p>
      <p class="msg" id="tpMsg" role="alert"></p>
      <div class="actions"><button type="button" class="btn ghost" data-x>취소</button><button type="button" class="btn primary" id="tpGo">발급하기</button></div>`);
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('#tpGo').onclick = async (ev) => {
      ev.target.disabled = true;
      m.querySelector('#tpMsg').textContent = '발급하는 중…';
      const { data: r, error: err } = await sb.functions.invoke('temp-password', {
        body: { user_id: u.id, send_email: m.querySelector('#tpMail').checked, redirect_to: location.origin + location.pathname },
      });
      const fail = err ? (await err.context?.json?.().catch(() => null))?.error || err.message : r?.error;
      if (fail || !r?.temp_password) { ev.target.disabled = false; m.querySelector('#tpMsg').textContent = '발급하지 못했어요. ' + (fail || ''); return; }
      const site = location.origin + location.pathname;
      const text = `[송가네 열두 모임] ${u.display_name || ''}님 임시 비밀번호: ${r.temp_password}\n${site} 에서 이메일(${u.email})과 임시 비밀번호로 로그인한 뒤 새 비밀번호를 정해 주세요.`;
      const mailLine = !m.querySelector('#tpMail').checked ? ''
        : r.mail?.sent ? '<p class="ok-text">재설정 안내 메일을 보냈어요. (스팸함도 확인하라고 알려 주세요)</p>'
        : `<p class="msg">메일은 보내지 못했어요${r.mail?.error ? ` (${esc(r.mail.error)})` : ''}. 아래 내용을 복사해서 직접 전해 주세요.</p>`;
      openModal(`
        <h2>임시 비밀번호를 발급했어요</h2>
        <p>${esc(u.display_name || '')} · ${esc(u.email)}</p>
        <div class="temp-pw"><code id="tpVal">${secretVal('임시 비밀번호', '•'.repeat(r.temp_password.length), esc(r.temp_password))}</code>
          <button type="button" class="btn sm primary" data-copy="pw">비밀번호 복사</button></div>
        ${mailLine}
        <label>전달할 안내 문구 <span class="muted small">(화면에는 비밀번호를 가려서 보여요. 복사하면 그대로 들어가요)</span><textarea id="tpText" rows="4" readonly>${esc(text.replace(r.temp_password, '•'.repeat(r.temp_password.length)))}</textarea></label>
        <div class="actions"><button type="button" class="btn" data-copy="text">안내 문구 복사</button><button type="button" class="btn primary" data-x>닫기</button></div>`);
      const box = $('#modalBody');
      box.querySelector('[data-x]').onclick = closeModal;
      box.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = async () => {
        const v = b.dataset.copy === 'pw' ? r.temp_password : text;
        try { await navigator.clipboard.writeText(v); toast('복사했어요'); }
        catch { box.querySelector('#tpText').select(); toast('복사가 안 되면 문구를 길게 눌러 복사해 주세요', true); }
      }));
    };
  };

  // 탈퇴 처리: 로그인 계정과 가입 정보를 즉시 삭제 (가계도 인물 정보는 남음)
  const withdraw = async (u) => {
    const ok = await confirmBox(`${u.display_name || u.email} 님을 탈퇴 처리할까요?\n\n로그인 계정과 가입 정보가 바로 삭제되고 되돌릴 수 없어요.\n가계도의 인물 정보와 쓴 글은 남아요.\n다시 이용하려면 새로 가입 신청해야 해요.`);
    if (!ok) return;
    const { data: r, error: err } = await sb.functions.invoke('delete-user', { body: { user_id: u.id } });
    const fail = err ? (await err.context?.json?.().catch(() => null))?.error || err.message : r?.error;
    if (fail) return toast('탈퇴 처리하지 못했어요. ' + fail, true);
    toast(`${u.display_name || u.email} 님을 탈퇴 처리했어요`);
    document.dispatchEvent(new Event('pending-changed'));
    members(body);
  };

  body.onclick = async (e) => {
    const wd = e.target.closest('[data-withdraw]');
    if (wd) return withdraw(data.find((x) => x.id === wd.closest('tr').dataset.uid));
    const tp = e.target.closest('[data-temp-pw]');
    if (tp) return tempPw(data.find((x) => x.id === tp.closest('tr').dataset.uid));
    const pk = e.target.closest('[data-pick-person]');
    if (pk) return pickPerson(data.find((x) => x.id === pk.closest('tr').dataset.uid));
    const b = e.target.closest('[data-st]');
    if (b) return upd(b.closest('tr').dataset.uid, { status: b.dataset.st });
    const gb = e.target.closest('[data-grant]');
    if (!gb) return;
    const u = data.find((x) => x.id === gb.closest('tr').dataset.uid);
    const who = state.byId.get(u.person_id);
    if (gb.dataset.grant === 'revoke') {
      if (!confirmBox(`${u.display_name} 님의 임시 편집 권한을 지금 해제할까요?`)) return;
      const { error: e2 } = await sb.from('edit_grants').update({ revoked_at: new Date().toISOString() }).eq('id', gb.dataset.gid);
      if (e2) return toast(e2.message, true);
      toast('해제했어요');
      return members(body);
    }
    const cur = activeGrant(u);
    const base = gb.dataset.grant === 'extend' && cur ? new Date(cur.expires_at) : new Date();
    const until = new Date(base.getTime() + 30 * 86400000);
    if (!confirmBox(`${u.display_name} 님에게 ${fmtDate(until.toISOString())}까지 임시 편집 권한을 줄까요?\n\n기준: ${who?.name || ''}\n범위: 형제자매와 그 아래 모든 자손, 그리고 이들의 배우자`)) return;
    if (cur) await sb.from('edit_grants').update({ revoked_at: new Date().toISOString() }).eq('id', cur.id);
    const { error: e3 } = await sb.from('edit_grants').insert({
      user_id: u.id, person_id: u.person_id, expires_at: until.toISOString(), granted_by_name: state.profile.display_name,
    });
    if (e3) return toast(e3.message, true);
    toast('임시 편집 권한을 줬어요');
    members(body);
  };
  body.onchange = (e) => {
    const s = e.target.closest('select[data-f]');
    if (s) upd(s.closest('tr').dataset.uid, { [s.dataset.f]: s.value || null });
  };
}

// ---------- 통계 ----------
const PAGE_LABEL = {
  dashboard: '대시보드', me: '내 정보', family: '가계도', person: '구성원 상세', records: '열두 모임 기록', origin: '지신공파 유래', hanja: '한자식 호칭',
  board: '게시판', notices: '게시판 글', issues: '논의 글', polls: '설문', admin: '관리',
  'family-tree': '가계도 · 전체보기', 'family-map': '가계도 · 확장형', 'family-lens': '가계도 · 방사형',
  'family-twelve': '가계도 · 축약형', 'family-list': '가계도 · 호칭표',
};
const PERIODS = [['7', '최근 7일'], ['30', '최근 30일'], ['90', '최근 90일'], ['all', '전체']];

const secText = (v) => {
  if (v == null) return '—';
  const t = Math.round(Number(v));
  if (t < 60) return `${t}초`;
  if (t < 3600) return `${Math.floor(t / 60)}분 ${t % 60}초`;
  return `${Math.floor(t / 3600)}시간 ${Math.floor((t % 3600) / 60)}분`;
};

async function stats(body, period = sessionStorage.getItem('statsPeriod') || '30') {
  const from = period === 'all' ? '2000-01-01T00:00:00Z'
    : new Date(Date.now() - (Number(period) - 1) * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) + 'T00:00:00+09:00';
  body.innerHTML = '<p class="muted">불러오는 중…</p>';
  const q = (fn) => sb.rpc(fn, { p_from: from });
  const [s, d, pg, pp] = await Promise.all([q('view_stats_summary'), q('view_stats_daily'), q('view_stats_pages'), q('view_stats_persons')]);
  const err = [s, d, pg, pp].find((r) => r.error);
  if (err) return (body.innerHTML = `<p class="msg">통계를 불러오지 못했어요: ${esc(err.error.message)}</p>`);
  const sum = s.data[0] || {};
  const n = (v) => Number(v || 0).toLocaleString('ko-KR');
  const bar = (v, max) => `<span class="stat-bar" style="width:${Math.round((Number(v) / max) * 100)}%"></span>`;
  const maxPv = Math.max(1, ...d.data.map((r) => Number(r.pv)));
  const maxPage = Math.max(1, ...pg.data.map((r) => Number(r.pv)));
  const card = (label, value, note) => `<div class="stat-card"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  body.innerHTML = `
    <div class="stat-head">
      <label>기간 <select id="statPeriod">${PERIODS.map(([v, l]) => `<option value="${v}" ${v === period ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="meta">세션 = 한 번 들어와 이용한 묶음 (30분 넘게 쉬면 새 세션) · 체류 시간 = 화면이 실제로 보인 시간 · 한국 시간 기준</p>
    </div>
    <div class="stat-cards">
      ${card('세션', n(sum.sessions), '방문 묶음')}
      ${card('UV', n(sum.uv), '들어온 사람')}
      ${card('PV', n(sum.pv), '화면 본 횟수')}
      ${card('평균 세션 시간', secText(sum.avg_session_s), '한 번 들어와 머문 시간')}
      ${card('세션당 PV', sum.pv_per_session ?? '—', '한 번에 본 화면 수')}
      ${card('평균 체류 시간', secText(sum.avg_view_s), '화면 하나에 머문 시간')}
    </div>

    <h3>메뉴별</h3>
    <div class="table-wrap"><table class="stat-table">
      <caption class="sr-only">메뉴별 UV, PV, 평균 체류 시간</caption>
      <thead><tr><th scope="col">메뉴</th><th scope="col" class="num">UV</th><th scope="col" class="num">PV</th><th scope="col" class="num">평균 체류</th><th scope="col"><span class="sr-only">PV 막대</span></th></tr></thead>
      <tbody>${pg.data.map((r) => `<tr><th scope="row">${esc(PAGE_LABEL[r.page] || r.page)}</th>
        <td class="num">${n(r.uv)}</td><td class="num">${n(r.pv)}</td><td class="num nowrap">${secText(r.avg_s)}</td><td class="bar-cell">${bar(r.pv, maxPage)}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted">기록이 없어요.</td></tr>'}</tbody></table></div>

    <h3>많이 본 구성원 상세</h3>
    <div class="table-wrap"><table class="stat-table">
      <caption class="sr-only">구성원 상세 열람 순위: UV, PV, 평균 체류 시간</caption>
      <thead><tr><th scope="col" class="num">순위</th><th scope="col">구성원</th><th scope="col" class="num">UV</th><th scope="col" class="num">PV</th><th scope="col" class="num">평균 체류</th></tr></thead>
      <tbody>${pp.data.map((r, i) => `<tr><td class="num">${i + 1}</td>
        <th scope="row">${esc(state.byId.get(r.person_id)?.name || '(삭제된 구성원)')}</th>
        <td class="num">${n(r.uv)}</td><td class="num">${n(r.pv)}</td><td class="num nowrap">${secText(r.avg_s)}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted">기록이 없어요.</td></tr>'}</tbody></table></div>

    <h3>날짜별</h3>
    <div class="table-wrap"><table class="stat-table">
      <caption class="sr-only">날짜별 세션, UV, PV, 평균 세션 시간</caption>
      <thead><tr><th scope="col">날짜</th><th scope="col" class="num">세션</th><th scope="col" class="num">UV</th><th scope="col" class="num">PV</th><th scope="col" class="num">평균 세션</th><th scope="col"><span class="sr-only">PV 막대</span></th></tr></thead>
      <tbody>${d.data.map((r) => `<tr><th scope="row" class="nowrap">${esc(fmtDate(r.day))}</th>
        <td class="num">${n(r.sessions)}</td><td class="num">${n(r.uv)}</td><td class="num">${n(r.pv)}</td><td class="num nowrap">${secText(r.avg_session_s)}</td><td class="bar-cell">${bar(r.pv, maxPv)}</td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">기록이 없어요.</td></tr>'}</tbody></table></div>

    <section class="stat-guide" aria-labelledby="statGuideTitle">
      <h3 id="statGuideTitle">통계 기준 안내</h3>
      <dl>
        <dt>세션</dt>
        <dd>마지막으로 화면을 연 뒤 30분 안에 다시 화면을 열면 같은 세션이에요. 30분 넘게 아무 화면도 열지 않으면 새 세션이 시작돼요. 휴대폰과 PC처럼 기기·브라우저가 다르면 따로 세요. 자정이 지나도 이어서 보면 1세션이에요.</dd>
        <dt>UV</dt>
        <dd>기간 안에 화면을 하나라도 본 사람 수예요. 같은 사람이 여러 번 들어와도 1명이에요.</dd>
        <dt>PV</dt>
        <dd>메뉴로 이동하거나 구성원 상세를 연 횟수예요. 같은 화면을 다시 그리는 경우(수정 취소·저장 등)는 세지 않아요.</dd>
        <dt>체류 시간</dt>
        <dd>화면이 실제로 보인 시간이에요. 다른 탭을 보거나 휴대폰 화면이 꺼진 동안은 빠지고, 한 화면은 최대 30분까지만 세요. 구성원 상세 창을 연 시간은 상세에, 창을 닫은 뒤 시간은 아래 메뉴에 들어가요.</dd>
        <dt>세션 시간</dt>
        <dd>한 세션 동안 본 화면들의 체류 시간을 더한 값이에요. 들어온 시각부터 나간 시각까지 잰 시간이 아니에요.</dd>
        <dt>날짜</dt>
        <dd>한국 시간 기준이에요. 자정을 넘긴 세션은 두 날짜에 각각 잡혀요.</dd>
        <dt>기록 범위</dt>
        <dd>승인된 구성원만 기록돼요(관리자 포함). 세션·체류 시간은 2026년 12월 18일부터 기록해요. 누가 누구를 봤는지는 화면에 보이지 않아요.</dd>
      </dl>
    </section>`;
  body.querySelector('#statPeriod').onchange = (e) => { sessionStorage.setItem('statsPeriod', e.target.value); stats(body, e.target.value); };
}

// ---------- 접속 로그 ----------
function device(ua = '') {
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : '기타';
  const br = /KAKAOTALK/i.test(ua) ? '카카오톡' : /SamsungBrowser/.test(ua) ? '삼성인터넷' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '기타';
  return `${os} · ${br}`;
}

async function accessLogs(body) {
  const { data, error } = await sb.from('access_logs').select('*').order('at', { ascending: false }).limit(300);
  if (error) return (body.innerHTML = `<p class="msg">${esc(error.message)}</p>`);
  body.innerHTML = `
    <p class="meta">최근 300건</p>
    <div class="table-wrap"><table>
      <caption class="sr-only">접속 로그</caption>
      <thead><tr><th scope="col">일시</th><th scope="col">이름</th><th scope="col">구분</th><th scope="col">기기</th></tr></thead>
      <tbody>${data.map((l) => `<tr>
        <td class="nowrap">${esc(fmtDateTime(l.at))}</td><td>${esc(l.user_name || '—')}</td>
        <td>${l.event === 'login' ? '로그인' : '방문'}</td><td title="${esc(l.user_agent)}">${esc(device(l.user_agent))}</td></tr>`).join('')
        || '<tr><td colspan="4" class="muted">기록이 없어요.</td></tr>'}</tbody></table></div>`;
}

// ---------- 변경 로그 ----------
async function changeLogs(body) {
  const { data, error } = await sb.from('change_logs').select('*').order('changed_at', { ascending: false }).limit(300);
  if (error) return (body.innerHTML = `<p class="msg">${esc(error.message)}</p>`);
  const ACT = { INSERT: '등록', UPDATE: '수정', DELETE: '삭제' };
  body.innerHTML = `
    <p class="meta">최근 300건 · 기록은 화면에서 수정·삭제할 수 없어요.</p>
    <div class="table-wrap"><table>
      <caption class="sr-only">변경 로그</caption>
      <thead><tr><th scope="col">일시</th><th scope="col">변경자</th><th scope="col">대상</th><th scope="col">작업</th><th scope="col">변경 항목</th></tr></thead>
      <tbody>${data.map((l) => `<tr>
        <td class="nowrap">${esc(fmtDateTime(l.changed_at))}</td>
        <td>${esc(l.changed_by_name || '—')}</td>
        <td>${esc(TABLE_LABEL[l.table_name] || l.table_name)} · ${esc(l.record_label || '')}</td>
        <td>${ACT[l.action] || esc(l.action)}</td>
        <td>${esc((l.changed_fields || []).map(fieldLabel).join(', '))}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted">기록이 없어요.</td></tr>'}</tbody></table></div>`;
}

// ---------- 백업 ----------
const BACKUP_TABLES = ['persons', 'profiles', 'edit_grants', 'leaders', 'person_photos', 'notices', 'issues', 'polls', 'poll_options', 'comments', 'reactions', 'change_logs', 'access_logs', 'page_views'];

async function fetchAll(table) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('*').range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

const LIMIT = 1024 ** 3; // 무료 플랜 1GB
const mb = (b) => (b / 1024 / 1024).toFixed(1) + 'MB';
async function showUsage() {
  const box = $('#usage');
  const { data, error } = await sb.rpc('admin_storage_usage');
  if (!box) return;
  if (error) { box.innerHTML = `<p class="msg">${esc(error.message)}</p>`; return; }
  const total = (data || []).reduce((n, r) => n + Number(r.bytes), 0);
  const pct = Math.min(100, (total / LIMIT) * 100);
  const NAME = { photos: '구성원 사진', board: '공지 사진' };
  box.innerHTML = `
    <p><strong>${mb(total)}</strong> / 1GB 사용 (${pct.toFixed(1)}%)</p>
    <div class="progress${pct > 80 ? ' warn' : ''}" role="img" aria-label="저장소 ${pct.toFixed(1)}% 사용"><span style="width:${pct}%"></span></div>
    <ul class="dots small">${(data || []).map((r) => `<li>${esc(NAME[r.bucket] || r.bucket)}: ${Number(r.files)}개 · ${mb(Number(r.bytes))} (평균 ${r.files ? Math.round(Number(r.bytes) / Number(r.files) / 1024) : 0}KB)</li>`).join('') || '<li>아직 사진이 없어요.</li>'}</ul>`;
}

function backup(body) {
  body.innerHTML = `
    <section class="panel">
      <h3>지금 백업 내려받기</h3>
      <p>모든 데이터(구성원, 계정, 공지, 논의, 설문, 댓글, 로그)를 JSON 파일 하나로 저장해요. 사진은 파일 경로만 들어가고, 누가 어디에 투표했는지는 익명 보호를 위해 빠져요.</p>
      <p class="muted small">연락처가 들어 있어서 비밀번호를 다시 확인하고, 내려받으면 다른 관리자와 슈퍼관리자에게 알림 메일이 가요.</p>
      <button type="button" class="btn primary" id="btnBackup">백업 파일 받기</button>
      <p class="msg" role="status" id="bkMsg"></p>
    </section>
    <section class="panel">
      <h3>사진 저장소 사용량</h3>
      <div id="usage"><p class="muted">불러오는 중…</p></div>
      <p class="muted small">무료 플랜 저장 공간은 1GB예요. 80%를 넘으면 오래된 사진을 정리하거나 유료 플랜(Pro)을 검토해요.</p>
    </section>
    <section class="panel">
      <h3>자동 백업</h3>
      <p>GitHub 비공개 저장소에서 매일 자동으로 백업해요. 데이터와 사진 파일이 모두 포함돼요. 설정 방법은 README의 ‘자동 백업’을 참고하세요.</p>
    </section>`;
  showUsage();
  // 연락처가 들어 있으므로 엑셀 명단과 같은 절차: 비밀번호 확인 + 관리자 알림 메일 + 기록
  $('#btnBackup').onclick = () => confirmSensitive({
    kind: 'backup_json',
    title: '전체 백업 내려받기',
    what: '구성원 전체 정보(<b>휴대전화·이메일·카카오톡 ID·거주지</b> 포함)와 가입자 계정·이메일, 글, 접속·변경 기록이 모두 들어 있어요.',
    onData: async (fetchData, progress) => {
      const msg = $('#bkMsg');
      const r = await fetchData();
      const dump = { version: 2, created_at: new Date().toISOString(), created_by: state.profile.display_name, tables: { persons: r.persons || [] } };
      for (const t of BACKUP_TABLES.filter((x) => x !== 'persons')) {
        progress(`백업 중… (${t})`);
        dump.tables[t] = await fetchAll(t);
      }
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `[개인정보] 송가네 전체 백업 ${ymd(new Date())} - 사용 후 삭제.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      msg.textContent = `백업 파일을 내려받았어요. 관리자 ${r.mailed}명에게 알림 메일을 보냈어요. 개인정보가 들어 있으니 다 쓰면 지워 주세요.`;
    },
  });
}

// ---------- 짧은 링크 (buly.kr) ----------
const SITE = 'https://song2mebaby.github.io/songsfamily/';
export async function makeShortLink(orgUrl, title) {
  const { data, error } = await sb.functions.invoke('buly', { body: { org_url: orgUrl, title } });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch { /* 무시 */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data.url;
}

async function shortLinks(body) {
  body.innerHTML = `
    <section class="panel">
      <h3>짧은 링크 만들기 <span class="muted">buly.kr</span></h3>
      <p class="muted small">밴드·카톡에 올릴 짧은 주소를 만들어요. 클릭 통계는 <a href="https://www.buly.kr" target="_blank" rel="noopener">buly.kr<span class="sr-only"> (새 창)</span></a>에 로그인해서 확인해요.</p>
      <div class="quick-links">
        <button type="button" class="btn sm" data-q="${SITE}" data-t="사이트 메인">사이트 메인</button>
        <button type="button" class="btn sm" data-q="${SITE}help.html" data-t="도움말">도움말</button>
        <button type="button" class="btn sm" data-q="${SITE}help.html#start" data-t="가입 방법">가입 방법</button>
        <button type="button" class="btn sm" data-q="${SITE}#/origin" data-t="지신공파 유래">지신공파 유래</button>
        <button type="button" class="btn sm" data-q="${SITE}#/hanja" data-t="한자식 호칭">한자식 호칭</button>
      </div>
      <form id="slForm" class="sl-form">
        <label>원래 주소 <input type="url" name="org_url" required placeholder="https://"></label>
        <label>메모 <input type="text" name="title" placeholder="예: 추석 모임 공지"></label>
        <button type="submit" class="btn primary">만들기</button>
      </form>
      <p class="msg" id="slMsg" role="status" aria-live="polite"></p>
    </section>
    <div class="table-wrap"><table>
      <caption class="sr-only">만든 짧은 링크 목록</caption>
      <thead><tr><th scope="col">짧은 주소</th><th scope="col">메모</th><th scope="col">원래 주소</th><th scope="col">만든 날</th><th scope="col"><span class="sr-only">작업</span></th></tr></thead>
      <tbody id="slRows"><tr><td colspan="5" class="muted">불러오는 중…</td></tr></tbody>
    </table></div>`;

  const load = async () => {
    const { data, error } = await sb.from('short_links').select('*').order('created_at', { ascending: false });
    if (error) return ($('#slRows').innerHTML = `<tr><td colspan="5" class="msg">${esc(error.message)}</td></tr>`);
    $('#slRows').innerHTML = data.length ? data.map((l) => `<tr>
      <td class="nowrap"><a href="${esc(l.short_url)}" target="_blank" rel="noopener">${esc(l.short_url)}</a></td>
      <td>${esc(l.title || '')}</td>
      <td class="url-cell"><span title="${esc(l.org_url)}">${esc(l.org_url)}</span></td>
      <td class="nowrap">${esc(fmtDate(l.created_at))}</td>
      <td class="nowrap"><button type="button" class="btn sm" data-copy="${esc(l.short_url)}">복사</button>
        <button type="button" class="btn sm ghost" data-del="${esc(l.id)}">삭제</button></td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">아직 만든 링크가 없어요.</td></tr>';
  };
  const make = async (url, title) => {
    const msg = $('#slMsg');
    msg.classList.remove('ok'); msg.textContent = '만드는 중…';
    try {
      const short = await makeShortLink(url, title);
      try { await navigator.clipboard.writeText(short); } catch { /* 무시 */ }
      msg.classList.add('ok'); msg.textContent = `${short} 를 만들고 복사했어요.`;
      load();
    } catch (e) { msg.textContent = '실패: ' + e.message; }
  };
  body.querySelector('.quick-links').onclick = (e) => {
    const b = e.target.closest('[data-q]');
    if (b) make(b.dataset.q, b.dataset.t);
  };
  $('#slForm').onsubmit = (e) => {
    e.preventDefault();
    make(e.target.org_url.value.trim(), e.target.title.value.trim());
  };
  $('#slRows').onclick = async (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('복사했어요'); } catch { toast('복사하지 못했어요', true); } return; }
    const d = e.target.closest('[data-del]');
    if (d && confirmBox('목록에서 지울까요? (buly.kr의 링크는 그대로 남아요)')) {
      await sb.from('short_links').delete().eq('id', d.dataset.del);
      load();
    }
  };
  load();
}
