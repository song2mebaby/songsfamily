// 내 정보: 가계도 속 나 연결(온보딩) + 내 정보 채우기
import { sb, state, $, esc, toast, loadPersons, loadMembers, photoUrl, ageText, yearsText, confirmBox, openLightbox } from './core.js';
import { openEdit, openDetail } from './family.js';
import { sortPersons } from './tree.js';
import { IDLE_HOURS } from './idle.js';

const me = () => state.byId.get(state.profile?.person_id);

/** 채우면 좋은 항목 */
export function missingFields(p) {
  if (!p) return [];
  const m = [];
  if (!p.photo_path) m.push('사진');
  if (!p.name_hanja) m.push('한자 이름');
  if (!p.gender) m.push('성별');
  if (!p.birth_year || !p.birth_md) m.push('생년월일');
  if (!p.phone) m.push('휴대전화');
  if (!p.region) m.push('거주지역');
  if (!p.father_id && !p.mother_id && !p.father_name && !p.mother_name) m.push('부모 연결');
  return m;
}

async function reloadProfile() {
  const { data } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
  if (data) state.profile = data;
}

export async function renderMe(view) {
  await loadMembers();
  const p = me();
  if (!p) return renderClaim(view);

  const miss = missingFields(p);
  const f = state.byId.get(p.father_id);
  const m = state.byId.get(p.mother_id);
  const s = state.byId.get(p.spouse_id);
  const kids = state.persons.filter((x) => x.father_id === p.id || x.mother_id === p.id).sort(sortPersons);
  const img = photoUrl(p);
  const total = 7;
  const { data: grants } = await sb.from('edit_grants').select('*').eq('user_id', state.session.user.id)
    .is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('expires_at', { ascending: false }).limit(1);
  const grant = grants?.[0];

  view.innerHTML = `
    <div class="page-head"><h2>내 정보</h2>
      <span class="head-btns">
        ${state.session?.user?.app_metadata?.provider === 'email' ? '<button type="button" class="btn" id="changePw">비밀번호 변경</button>' : ''}
        <button type="button" class="btn primary" id="editMe">내 정보 수정</button></span></div>

    ${grant ? `<p class="todo-banner grant-banner"><strong>임시 편집 권한이 있어요.</strong>
      형제자매와 그 아래 자녀·손주(배우자 포함) 정보를 수정할 수 있어요.
      <span>~${new Date(grant.expires_at).toLocaleDateString('ko-KR')}까지</span></p>` : ''}
    <section class="panel me-card">
      ${img ? `<button type="button" class="photo-zoom" id="meZoom" aria-label="내 사진 크게 보기"><img class="detail-photo" src="${esc(img)}" alt=""></button>` : `<span class="avatar lg" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`}
      <div>
        <p class="me-name">${esc(p.name)} ${p.name_hanja ? `<span class="hanja" lang="zh">${esc(p.name_hanja)}</span>` : ''}</p>
        <p class="muted">${esc([p.generation ? `${p.generation}세(世)` : '', yearsText(p), ageText(p)].filter(Boolean).join(' · '))}</p>
        <div class="progress" role="img" aria-label="정보 입력 ${total - miss.length}/${total}">
          <span style="width:${((total - miss.length) / total) * 100}%"></span>
        </div>
        <p class="small">${miss.length ? `채우면 좋은 정보: <strong>${miss.map(esc).join(', ')}</strong>` : '필요한 정보를 모두 채웠어요. 고마워요!'}</p>
      </div>
    </section>

    <section class="panel">
      <h3>우리 가족 연결</h3>
      <p class="muted small">가족이 가계도에 없으면 여기서 바로 등록하세요. 등록한 가족 정보는 나도 수정할 수 있어요.</p>
      <dl class="kv">
        <dt>아버지</dt><dd>${f ? `<button type="button" class="linkish" data-pid="${esc(f.id)}">${esc(f.name)}</button>` : `${p.father_name ? `${esc(p.father_name)} <span class="muted">(가계도 밖)</span> ` : ''}<button type="button" class="btn sm" data-add="father">아버지 등록</button>`}</dd>
        <dt>어머니</dt><dd>${m ? `<button type="button" class="linkish" data-pid="${esc(m.id)}">${esc(m.name)}</button>` : `${p.mother_name ? `${esc(p.mother_name)} <span class="muted">(가계도 밖)</span> ` : ''}<button type="button" class="btn sm" data-add="mother">어머니 등록</button>`}</dd>
        <dt>배우자</dt><dd>${s ? `<button type="button" class="linkish" data-pid="${esc(s.id)}">${esc(s.name)}</button>` : `<button type="button" class="btn sm" data-add="spouse">배우자 등록</button>`}</dd>
        <dt>자녀</dt><dd>${kids.map((k) => `<button type="button" class="linkish" data-pid="${esc(k.id)}">${esc(k.name)}</button>`).join(', ')}
          <button type="button" class="btn sm" data-add="child">자녀 등록</button></dd>
      </dl>
      <p class="muted small">이미 가계도에 있는 부모님을 연결하려면 <strong>내 정보 수정</strong>에서 아버지·어머니를 고르세요.
        배우자로 들어온 경우 가계도에 없는 친정·처가 부모님은 같은 곳의 <strong>직접입력 (배우자만)</strong>으로 이름만 적을 수 있어요.</p>
    </section>

    <section class="panel">
      <h3>로그인 보안</h3>
      <p class="small">개인정보 보호를 위해 ${IDLE_HOURS[state.profile?.role] ?? 6}시간 동안 사용하지 않으면 이 기기에서 자동으로 로그아웃돼요. (관리자 1시간, 구성원 6시간)</p>
      <p class="small muted">다른 사람의 휴대폰이나 공용 컴퓨터에서 로그인한 적이 있다면 아래 버튼으로 모든 기기에서 한 번에 로그아웃할 수 있어요.</p>
      <button type="button" class="btn danger" id="logoutAll">모든 기기에서 로그아웃</button>
    </section>
    <section class="panel" id="kakaoLink">
      <h3>카카오 로그인 연결</h3>
      <p class="muted small">불러오는 중…</p>
    </section>
    <section class="panel">
      <h3>도움이 필요하면</h3>
      <ul class="dots">
        <li><a href="help.html#write">정보 작성 방법 보기</a></li>
        <li>다른 사람과 잘못 연결됐다면 관리자에게 알려 주세요.</li>
      </ul>
    </section>`;

  view.querySelector('#meZoom')?.addEventListener('click', () => openLightbox(img, p.name));
  view.querySelector('#logoutAll').onclick = async () => {
    if (!(await confirmBox('이 기기를 포함해 로그인된 모든 기기에서 로그아웃할까요?\n다른 기기에서도 다시 로그인해야 해요.'))) return;
    const { error } = await sb.auth.signOut({ scope: 'global' });
    if (error) toast('로그아웃하지 못했어요. ' + error.message, true);
  };
  renderKakaoLink(view.querySelector('#kakaoLink'));
  view.querySelector('#changePw')?.addEventListener('click', () => import('./password.js').then((m) => m.openNewPassword()));
  view.querySelector('#editMe').onclick = () => openEdit(p, {}, { afterSave: () => renderMe(view) });
  view.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = () => openDetail(b.dataset.pid)));
  view.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => addRelative(view, p, b.dataset.add)));
}

function addRelative(view, p, kind) {
  const done = async () => { await loadPersons(); renderMe(view); };
  if (kind === 'father' || kind === 'mother') {
    const isF = kind === 'father';
    return openEdit(null, { gender: isF ? 'M' : 'F', generation: isF && p.generation ? p.generation - 1 : null }, {
      title: isF ? '아버지 등록' : '어머니 등록',
      afterSave: async (id) => {
        const { error } = await sb.from('persons').update(isF ? { father_id: id } : { mother_id: id }).eq('id', p.id);
        if (error) toast('연결 실패: ' + error.message, true);
        // 부모 두 분이 모두 있으면 서로 배우자로 연결
        const other = state.byId.get(isF ? p.mother_id : p.father_id);
        if (other && !other.spouse_id) await sb.from('persons').update({ spouse_id: id }).eq('id', other.id);
        await done();
      },
    });
  }
  if (kind === 'spouse') {
    return openEdit(null, { spouse_id: p.id, gender: p.gender === 'M' ? 'F' : p.gender === 'F' ? 'M' : null, marriage_year: p.marriage_year, marriage_md: p.marriage_md }, { title: '배우자 등록', afterSave: done });
  }
  const sp = state.byId.get(p.spouse_id);
  const father = p.gender === 'F' ? sp : p;
  const mother = p.gender === 'F' ? p : sp;
  return openEdit(null, { father_id: father?.id, mother_id: mother?.id, generation: p.generation ? p.generation + 1 : null }, { title: '자녀 등록', afterSave: done });
}

// ---------------- 처음: 가계도 속 나 연결 ----------------
function renderClaim(view) {
  const linked = new Set(state.members.map((x) => x.person_id).filter(Boolean));
  const name = state.profile?.display_name || '';
  view.innerHTML = `
    <div class="page-head"><h2>내 정보</h2></div>
    <section class="panel onboard">
      <h3>1단계 · 가계도에서 나를 찾아 주세요</h3>
      <p>관리자나 다른 가족이 이미 나를 등록해 두었을 수 있어요. 나를 찾아 <strong>이 사람이 나예요</strong>를 누르면 연결돼요.
        연결하면 내 정보와 부모·배우자·자녀 정보를 직접 고칠 수 있어요.</p>
      <label class="search">이름으로 찾기 <input type="search" id="claimQ" value="${esc(name)}" placeholder="이름 입력"></label>
      <ul class="claim-list" id="claimList"></ul>
    </section>
    <section class="panel onboard">
      <h3>2단계 · 가계도에 내가 없나요?</h3>
      <p>나를 새로 등록하면 바로 연결돼요. 부모님이 가계도에 있다면 등록할 때 아버지·어머니를 골라 주세요.</p>
      <button type="button" class="btn primary" id="claimNew">나를 새로 등록하기</button>
    </section>`;

  const draw = () => {
    const q = $('#claimQ').value.trim();
    const rows = state.persons
      .filter((p) => !q || p.name.includes(q) || (p.name_hanja || '').includes(q))
      .sort(sortPersons)
      .slice(0, 30);
    $('#claimList').innerHTML = rows.length
      ? rows.map((p) => {
        const f = state.byId.get(p.father_id);
        const m = state.byId.get(p.mother_id);
        const taken = linked.has(p.id);
        const info = [p.birth_year ? `${p.birth_year}년생` : '', f || m ? `부모: ${[f?.name, m?.name].filter(Boolean).join('·')}` : '', p.is_deceased ? '작고' : ''].filter(Boolean).join(' · ');
        return `<li>
          <span><strong>${esc(p.name)}</strong> <span class="muted">${esc(info)}</span></span>
          ${taken ? '<span class="tag">다른 계정과 연결됨</span>'
            : p.is_deceased ? ''
            : `<button type="button" class="btn sm primary" data-claim="${esc(p.id)}">이 사람이 나예요</button>`}
        </li>`;
      }).join('')
      : `<li class="muted">"${esc(q)}" 이름이 가계도에 없어요. 아래에서 새로 등록해 주세요.</li>`;
  };
  $('#claimQ').oninput = draw;
  draw();

  $('#claimList').onclick = async (e) => {
    const b = e.target.closest('[data-claim]');
    if (!b) return;
    const p = state.byId.get(b.dataset.claim);
    if (!confirmBox(`가계도의 "${p.name}"${p.birth_year ? ` (${p.birth_year}년생)` : ''} 님이 본인이 맞나요?\n연결 후에는 관리자만 바꿀 수 있어요.`)) return;
    const { error } = await sb.rpc('claim_person', { pid: p.id });
    if (error) return toast(error.message, true);
    await reloadProfile();
    toast('연결됐어요. 이제 내 정보를 채워 주세요');
    renderMe(view);
  };

  $('#claimNew').onclick = () => openEdit(null, { name }, {
    title: '나를 새로 등록',
    afterSave: async (id) => {
      const { error } = await sb.rpc('claim_person', { pid: id });
      if (error) toast('등록은 됐지만 연결하지 못했어요: ' + error.message, true);
      await reloadProfile();
      renderMe(view);
    },
  });
}

// 이메일로 가입한 계정에 카카오 로그인을 붙이거나 떼기 (Supabase 수동 계정 연결)
async function renderKakaoLink(box) {
  if (!box) return;
  const { data, error } = await sb.auth.getUserIdentities();
  if (error) { box.innerHTML = `<h3>카카오 로그인 연결</h3><p class="msg">연결 상태를 불러오지 못했어요. ${esc(error.message)}</p>`; return; }
  const ids = data?.identities || [];
  const kakao = ids.find((i) => i.provider === 'kakao');
  const email = ids.find((i) => i.provider === 'email');
  if (kakao) {
    box.innerHTML = `<h3>카카오 로그인 연결</h3>
      <p class="small"><span class="ds-badge ds-badge--positive">연결됨</span> 카카오로도 이 계정에 로그인할 수 있어요.</p>
      ${email ? `<p class="muted small">이메일·비밀번호 로그인도 그대로 쓸 수 있어요.</p>
      <button type="button" class="btn" id="kakaoUnlink">카카오 연결 해제</button>`
      : '<p class="muted small">카카오로 가입한 계정이라 연결을 해제할 수 없어요. 위에서 비밀번호를 정하면 이메일로도 로그인할 수 있어요.</p>'}`;
    box.querySelector('#kakaoUnlink')?.addEventListener('click', async () => {
      if (!(await confirmBox('카카오 연결을 해제할까요?\n해제하면 이메일과 비밀번호로만 로그인할 수 있어요.'))) return;
      const { error: er } = await sb.auth.unlinkIdentity(kakao);
      if (er) return toast('해제하지 못했어요. ' + er.message, true);
      toast('카카오 연결을 해제했어요.');
      renderKakaoLink(box);
    });
    return;
  }
  box.innerHTML = `<h3>카카오 로그인 연결</h3>
    <p class="small">카카오를 연결하면 다음부터 <b>카카오로 시작하기</b>만 눌러도 이 계정으로 들어와요. 이메일·비밀번호 로그인도 그대로 쓸 수 있어요.</p>
    <p class="muted small">연결하지 않고 로그인 화면에서 카카오를 누르면 계정이 하나 더 생길 수 있어요. 꼭 여기서 먼저 연결해 주세요.</p>
    <button type="button" class="btn kakao" id="kakaoLinkBtn">카카오 계정 연결하기</button>`;
  box.querySelector('#kakaoLinkBtn').onclick = async () => {
    sessionStorage.setItem('kakaoLinking', '1');
    const { error: er } = await sb.auth.linkIdentity({ provider: 'kakao', options: { redirectTo: location.origin + location.pathname + '#/me' } });
    if (er) {
      sessionStorage.removeItem('kakaoLinking');
      toast(/already|exists/i.test(er.message)
        ? '이 카카오 계정은 이미 다른 가입 계정에 연결돼 있어요. 관리자에게 알려 주세요.'
        : '연결하지 못했어요. ' + er.message, true);
    }
  };
}
