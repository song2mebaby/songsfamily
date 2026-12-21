// 관리 › 구성원 명단: 가계도 구성원을 표로 확인하고, 비밀번호를 다시 확인한 뒤 엑셀로 내려받기
// 내려받기를 요청하면 다른 관리자·슈퍼관리자에게 알림 메일이 가고 기록이 남음 (Edge Function export-persons)
import { sb, state, esc, toast, openModal, closeModal, fmtDateTime, ymd } from './core.js';
import { sortPersons } from './tree.js';

const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm';
const G = { M: '남', F: '여' };
const mdText = (md) => (md ? `${Number(md.slice(0, 2))}월 ${Number(md.slice(3))}일` : '');

export async function renderRoster(body) {
  const rows = [...state.persons].sort((a, b) => (a.generation ?? 99) - (b.generation ?? 99) || sortPersons(a, b));
  const name = (id) => state.byId.get(id)?.name || '';
  body.innerHTML = `
    <div class="roster-head">
      <div>
        <p class="meta">가계도에 등록된 구성원 <strong>${rows.length}명</strong>이에요. 이 화면에는 연락처가 나오지 않아요.</p>
      </div>
      <button type="button" class="btn primary" id="btnExport">엑셀로 내려받기</button>
    </div>
    <label class="search roster-search"><span class="sr-only">이름 검색</span><input type="search" id="rosterQ" placeholder="이름 검색"></label>
    <div class="table-wrap"><table class="roster-table">
      <caption class="sr-only">구성원 명단: 세, 이름, 한자, 성별, 출생, 아버지, 어머니, 배우자, 작고</caption>
      <thead><tr><th scope="col">세</th><th scope="col">이름</th><th scope="col">한자</th><th scope="col">성별</th><th scope="col">출생</th><th scope="col">아버지</th><th scope="col">어머니</th><th scope="col">배우자</th><th scope="col">작고</th></tr></thead>
      <tbody id="rosterBody">${rows.map((p) => `<tr data-name="${esc(p.name)}">
        <td class="nowrap">${p.generation ? `${p.generation}세` : ''}</td>
        <th scope="row">${esc(p.name)}</th>
        <td lang="zh">${esc(p.name_hanja || '')}</td>
        <td>${G[p.gender] || ''}</td>
        <td class="nowrap">${p.birth_year || ''}${p.birth_md ? ` · ${mdText(p.birth_md)}${p.birth_lunar ? '(음)' : ''}` : ''}</td>
        <td>${esc(name(p.father_id) || p.father_name || '')}</td>
        <td>${esc(name(p.mother_id) || p.mother_name || '')}</td>
        <td>${esc(name(p.spouse_id))}</td>
        <td>${p.is_deceased ? '작고' : ''}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <h3>개인정보 파일 내려받기 기록 <span class="muted small">(명단 엑셀 · 전체 백업)</span></h3>
    <div id="exportLogs"><p class="muted">불러오는 중…</p></div>`;

  body.querySelector('#rosterQ').oninput = (e) => {
    const q = e.target.value.trim();
    body.querySelectorAll('#rosterBody tr').forEach((tr) => { tr.hidden = !!q && !tr.dataset.name.includes(q); });
  };
  body.querySelector('#btnExport').onclick = () => openExport(body);
  loadLogs(body);
}

async function loadLogs(body) {
  const box = body.querySelector('#exportLogs');
  const { data, error } = await sb.from('export_logs').select('*').order('at', { ascending: false }).limit(20);
  if (!box.isConnected) return;
  if (error) { box.innerHTML = `<p class="muted">기록을 불러오지 못했어요. (${esc(error.message)})</p>`; return; }
  box.innerHTML = data?.length ? `<div class="table-wrap"><table>
      <caption class="sr-only">최근 엑셀 내려받기 기록 20건</caption>
      <thead><tr><th scope="col">시각</th><th scope="col">요청한 관리자</th><th scope="col">종류 · 결과</th><th scope="col">알림 메일</th></tr></thead>
      <tbody>${data.map((l) => `<tr>
        <td class="nowrap">${esc(fmtDateTime(l.at))}</td>
        <td>${esc(l.user_name || '')}<br><small class="muted">${esc(l.user_email || '')}</small></td>
        <td>${l.kind === 'backup_json' ? '전체 백업' : '명단 엑셀'} · ${l.mail_ok ? `내려받음 · ${l.row_count}명` : `<span class="st-rejected">멈춤</span> <small class="muted">${esc(l.note || '')}</small>`}</td>
        <td>${l.mailed_to?.length ? `${l.mailed_to.length}명에게 ${l.mail_ok ? '보냄' : '보내지 못함'}` : '—'}</td>
      </tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">아직 내려받은 기록이 없어요.</p>';
}

// 개인정보가 든 파일 내려받기 전 확인 창 (엑셀 명단·전체 백업 공용)
// 비밀번호 확인 → 다른 관리자·슈퍼관리자 알림 메일 → 기록 → 서버가 구성원 전체 정보를 돌려줌
export function confirmSensitive({ kind, title, what, onData }) {
  const m = openModal(`
    <h2>${esc(title)}</h2>
    <div class="ds-callout ds-callout--warning export-warn" role="note">
      <span aria-hidden="true">!</span>
      <div>
        <strong>개인정보가 들어 있는 파일이에요.</strong>
        <ul>
          <li>${what}</li>
          <li>가족 일 외에는 쓰지 말고, 단톡방·메일·클라우드에 올리거나 다른 사람에게 보내지 마세요.</li>
          <li>다 쓴 파일은 컴퓨터와 휴대폰에서 바로 지워 주세요.</li>
        </ul>
      </div>
    </div>
    <div class="ds-callout ds-callout--info export-mail" role="note">
      <span aria-hidden="true">✉</span>
      <div><strong>내려받으면 다른 관리자와 슈퍼관리자 모두에게 알림 메일이 가요.</strong>
        메일에는 요청한 사람(${esc(state.profile?.display_name || '')}), 시각, 인원이 적혀요. 내려받은 기록은 관리 › 구성원 명단에도 남아요.</div>
    </div>
    <form id="exportForm" novalidate>
      <label>본인 확인을 위해 비밀번호를 다시 입력해 주세요
        <input type="password" name="password" autocomplete="current-password" required aria-describedby="exportMsg"></label>
      <label class="check"><input type="checkbox" name="agree" required> 위 내용을 확인했고, 가족 일에만 쓰겠습니다.</label>
      <p class="msg" id="exportMsg" role="status" aria-live="polite"></p>
      <div class="actions">
        <button type="button" class="btn ghost" data-x>취소</button>
        <button type="submit" class="btn primary" id="exportGo">확인하고 내려받기</button>
      </div>
    </form>`);
  const form = m.querySelector('#exportForm');
  const msg = m.querySelector('#exportMsg');
  m.querySelector('[data-x]').onclick = closeModal;
  form.password.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    msg.className = 'msg'; msg.textContent = '';
    if (!form.password.value) { msg.textContent = '비밀번호를 입력해 주세요.'; form.password.focus(); return; }
    if (!form.agree.checked) { msg.textContent = '주의 내용을 확인했다고 체크해 주세요.'; form.agree.focus(); return; }
    const go = m.querySelector('#exportGo');
    go.disabled = true; go.textContent = '확인하는 중…';
    try {
      await onData(async () => {
        const { data: r, error: err } = await sb.functions.invoke('export-persons', { body: { kind, password: form.password.value, site: location.origin + location.pathname } });
        const fail = err ? (await err.context?.json?.().catch(() => null))?.error || err.message : r?.error;
        if (fail) throw new Error(fail);
        return r;
      }, (t) => { go.textContent = t; });
      closeModal();
    } catch (ex) {
      msg.textContent = String(ex.message || ex);
      form.password.value = ''; form.password.focus();
      go.disabled = false; go.textContent = '확인하고 내려받기';
    }
  };
}

function openExport(body) {
  confirmSensitive({
    kind: 'persons_xlsx',
    title: '구성원 명단 엑셀 내려받기',
    what: '이름, 생년월일, 가족 관계와 <b>휴대전화·이메일·카카오톡 ID·거주지</b>까지 모두 들어 있어요.',
    onData: async (fetchData) => {
      // 엑셀 도구를 먼저 불러옴 (못 불러오면 메일도 보내지 않음)
      const XLSX = await import(XLSX_URL).catch(() => { throw new Error('엑셀 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'); });
      try {
        const r = await fetchData();
        saveXlsx(XLSX, r.persons || [], r.at);
        toast(`엑셀을 내려받았어요. 관리자 ${r.mailed}명에게 알림 메일을 보냈어요`);
      } finally { loadLogs(body); }
    },
  });
}

function saveXlsx(XLSX, persons, at) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  const nm = (id) => byId.get(id)?.name || '';
  const list = [...persons].sort((a, b) => (a.generation ?? 99) - (b.generation ?? 99) || sortPersons(a, b));
  const rows = list.map((p) => ({
    '세(世)': p.generation ?? '',
    이름: p.name,
    '한자 이름': p.name_hanja || '',
    성별: G[p.gender] || '',
    출생연도: p.birth_year ?? '',
    생일: mdText(p.birth_md),
    '생일 음력': p.birth_lunar ? '음력' : '',
    생시: p.birth_time || '',
    '출생 순서': p.sort_order || '',
    아버지: nm(p.father_id) || p.father_name || '',
    어머니: nm(p.mother_id) || p.mother_name || '',
    배우자: nm(p.spouse_id),
    결혼연도: p.marriage_year ?? '',
    결혼기념일: mdText(p.marriage_md),
    작고: p.is_deceased ? '작고' : '',
    사망연도: p.death_year ?? '',
    기일: mdText(p.death_md),
    '기일 음력': p.death_lunar ? '음력' : '',
    '별세 장소': p.death_place || '',
    휴대전화: p.phone || '',
    이메일: p.email || '',
    카카오톡: p.kakao_id || '',
    거주지: p.region || '',
    소개: p.bio || '',
    등록일: p.created_at ? fmtDateTime(p.created_at) : '',
    수정일: p.updated_at ? fmtDateTime(p.updated_at) : '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = Object.keys(rows[0] || { 이름: '' }).map((k) => ({ wch: ['소개'].includes(k) ? 40 : ['이메일', '등록일', '수정일'].includes(k) ? 20 : 12 }));
  ws['!autofilter'] = { ref: ws['!ref'] };
  const info = XLSX.utils.aoa_to_sheet([
    ['송가네 열두 모임 구성원 명단'],
    ['내려받은 사람', state.profile?.display_name || ''],
    ['내려받은 시각', at || ''],
    ['인원', `${rows.length}명`],
    [],
    ['주의', '개인정보(연락처 포함)가 들어 있어요. 가족 일 외에는 쓰지 말고, 다른 사람에게 보내지 마세요.'],
    ['삭제', '다 쓴 파일은 컴퓨터·휴대폰·다운로드 폴더·휴지통에서 바로 지워 주세요. 메일·메신저·클라우드에 올렸다면 거기서도 지워 주세요.'],
    ['기록', '이 파일을 내려받은 사실은 다른 관리자와 슈퍼관리자에게 메일로 알려졌고, 관리 화면에 기록돼 있어요.'],
  ]);
  info['!cols'] = [{ wch: 14 }, { wch: 80 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '구성원');
  XLSX.utils.book_append_sheet(wb, info, '안내');
  XLSX.writeFile(wb, `[개인정보] 송가네 구성원 명단 ${ymd(new Date())} - 사용 후 삭제.xlsx`);
}
