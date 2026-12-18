// 지신공파 유래 (여산 송씨 역사)
import { genBadge } from './dates.js';
// 인물·지명은 위키백과로 연결: 제목이 정확히 일치하는 문서가 있으면 바로 이동, 없으면 검색 결과로 이동
const W = (term, label = term) =>
  `<a class="wiki" href="https://ko.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(term)}&amp;go=Go" target="_blank" rel="noopener">${label}<span class="sr-only"> (위키백과, 새 창)</span></a>`;

export const HANGNYEOL = [
  [24, '종', '鍾', '앞'], [25, '호', '浩', '뒤'], [26, '영', '榮', '앞'], [27, '섭', '燮', '뒤', { k: '현', h: '炫', note: '할아버지께서 현(炫)으로 바꾸심' }],
  [28, '기', '基', '앞'], [29, '현', '鉉', '뒤'], [30, '락', '洛', '앞'], [31, '화', '和', '뒤'],
  [32, '형', '炯', '앞'], [33, '균', '均', '뒤'], [34, '석', '錫', '앞'], [35, '수', '洙', '뒤'],
  [36, '병', '秉', '앞'], [37, '희', '熙', '뒤'], [38, '규', '奎', '앞'], [39, '진', '鎭', '뒤'],
  [40, '한', '漢', '앞'], [41, '상', '相', '뒤'],
];
// 5번째 값: 집안에서 바꿔 쓰는 항렬자 (예: 27세 燮 → 炫)
// 항렬자 부수 (오행 순환: 금 → 수 → 목 → 화 → 토)
// 가승(家乘) 계보: 시조부터 22세까지는 가승 비석, 23·24세는 가계도 구성원 기준
// 넷째 값: 위키백과 문서. 송송례만 인물 문서가 있고, 유익·분·린은 '여산 송씨' 문서에 소개돼 있어요.
const GASEUNG = [
  [1, '유익', '', '여산_송씨'], [2, '숙문'], [3, '희식'], [4, '송례', '', '송송례'], [5, '분', '', '여산_송씨'], [6, '린', '지신공파의 파조', '여산_송씨'],
  [7, '교'], [8, '희'], [9, '계성'], [10, '복형'], [11, '위'], [12, '인지'], [13, '백용'], [14, '종문'],
  [15, '태우'], [16, '유후'], [17, '두상'], [18, '시택'], [19, '사길'], [20, '덕명'], [21, '성재'], [22, '지순'], [23, '형옥'], [24, '종균'],
];

const OHAENG = { 鍾: '金', 浩: '水', 榮: '木', 燮: '火', 基: '土', 鉉: '金', 洛: '水', 和: '木', 炯: '火', 均: '土',
  錫: '金', 洙: '水', 秉: '木', 熙: '火', 奎: '土', 鎭: '金', 漢: '水', 相: '木' };

export function renderOrigin(view) {
  view.innerHTML = `
    <div class="page-head"><h2>지신공파 유래</h2></div>
    <p class="lead">여산 송씨(礪山 宋氏)의 시조와 분파, 본관 여산의 내력, 지신공파(知申公派) 항렬표예요.
      밑줄 친 인물·지명을 누르면 위키백과가 새 창으로 열려요.</p>

    <nav class="origin-toc" aria-label="이 페이지 목차">
      <a href="#o-root">유래와 시조</a><a href="#o-branch">분파</a><a href="#o-gaseung">가승 계보</a><a href="#o-place">여산 지역 유래</a><a href="#o-hang">지신공파 항렬표</a>
    </nav>

    <section class="panel origin" id="o-root" aria-labelledby="h-root">
      <h3 id="h-root">유래와 시조</h3>
      <p>송씨(宋氏)의 도시조(都始祖)는 ${W('당나라', '당(唐)')}나라에서 호부상서(戶部尙書)를 지낸 ${W('송주은', '송주은(宋柱殷)')}이며,
        그의 7세손인 ${W('송순공', '송순공(宋舜恭)')}의 후손 ${W('송자영', '자영(自英)')}이 세 아들을 두었는데,
        <strong>맏아들 ${W('송유익', '송유익(宋惟翊)')}을 시조로 하는 ${W('여산 송씨', '여산 송씨(礪山 宋氏)')}</strong>와
        둘째 아들 ${W('송천익', '송천익(宋天翊)')}의 후손에서 은진군(恩津君) <strong>${W('송대원', '송대원(宋大原)')}을 시조로 하는 ${W('은진 송씨', '은진 송씨(恩津 宋氏)')}</strong>가 있고,
        셋째 <strong>${W('송문익', '송문익(宋文翊)')}을 시조로 하는 ${W('서산 송씨', '서산 송씨(瑞山 宋氏)')}</strong>가 있다.</p>
      <p>여산 송씨는 ${W('고려')}시대에 공을 세워 여산군(礪山君)에 봉해진 송유익(宋惟翊)을 시조로 하고 있다.
        시조 송유익은 은청광록대부(銀靑光祿大夫)로 추밀원부사(樞密院副使)에 추증되었다.</p>
      <p><strong>중시조는 ${W('송송례', '송송례(宋松禮)')}</strong>이며 시조 송유익의 증손이다.
        송송례는 지추밀원사(知樞密院事)로 ${W('원나라')} 도원수(都元帥) ${W('흔도', '홀돈(忽敦)')}, 부원수(副元帥) ${W('홍다구', '다구(茶丘)')}와 함께
        ${W('고려 충렬왕', '충렬왕')} 때 좌명공신(佐命功臣)으로 삼중대광(三重大匡) 문하시중(門下侍中) 판전리사사(判典理司事)에 올라
        여량부원군(礪良府院君)에 봉해졌다.</p>
      <p>그의 손자 대에 와서 개성원윤을 지낸 <strong>${W('송운 (고려)', '송운')}을 파조(派祖)로 하는 원윤공파(元尹公派)</strong>,
        밀직부사를 지낸 <strong>${W('송방영', '송방영(宋邦英)')}을 파조로 하는 밀직공파(密直公派)</strong>,
        소윤을 지낸 <strong>${W('송원미', '송원미(宋元美)')}를 파조로 하는 소윤공파(少尹公派)</strong>,
        지신사를 지낸 <strong>${W('송린', '송린(宋璘)')}을 파조로 하는 지신공파(知申公派)</strong>,
        정가공을 지낸 <strong>${W('송서 (고려)', '송서(宋瑞)')}를 파조로 하는 정가공파(正嘉公派)</strong> 등
        크게 다섯 파로 갈라져서 세계(世系)를 이어왔다.</p>
    </section>

    <section class="panel origin" id="o-branch" aria-labelledby="h-branch">
      <h3 id="h-branch">분파</h3>
      <div class="branch">
        <div class="b-root">시조 ${W('송유익', '송유익(宋惟翊)')} <span class="muted">→ 중시조 ${W('송송례', '송송례(宋松禮)')}</span></div>
        <div class="b-cols">
          <div class="b-col">
            <p class="b-gen">5세 ${W('송염', '송염(宋琰)')}</p>
            <ul>
              <li>원윤공파(元尹公派) <span class="muted">${W('송운 (고려)', '송운')}</span></li>
              <li>밀직공파(密直公派) <span class="muted">${W('송방영')}</span></li>
              <li>소윤공파(少尹公派) <span class="muted">${W('송원미')}</span></li>
            </ul>
          </div>
          <div class="b-col">
            <p class="b-gen">5세 ${W('송분', '송분(宋玢)')}</p>
            <ul>
              <li class="mine"><strong>지신공파(知申公派)</strong> <span class="muted">${W('송린')}</span> <span class="tag">우리 파</span></li>
              <li>정가공파(正嘉公派) <span class="muted">${W('송서 (고려)', '송서')}</span></li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="panel origin" id="o-gaseung" aria-labelledby="h-gaseung">
      <h3 id="h-gaseung">가승(家乘) 계보</h3>
      <p class="muted">시조부터 24세까지 (22세까지는 가승 비석, 23·24세는 가계도 기준)</p>
      <ol class="gaseung">${GASEUNG.map(([se, name, note, wiki]) => {
        const doc = wiki === '송송례' ? '송송례 문서' : '여산 송씨 문서';
        return `<li class="${[note ? 'mine' : '', wiki ? 'has-wiki' : ''].filter(Boolean).join(' ')}">
        <span class="gs-se">${se === 1 ? '시조' : `${se}세`}</span>
        ${wiki
          ? `<a class="gs-name wiki" href="https://ko.wikipedia.org/wiki/${encodeURIComponent(wiki)}" target="_blank" rel="noopener" title="위키백과 ${doc}">${name}<span class="sr-only"> (위키백과 ${doc}, 새 창)</span></a>`
          : `<strong class="gs-name">${name}</strong>`}${note ? `<span class="gs-note">${note}</span>` : ''}</li>`;
      }).join('')}</ol>
      <p class="muted small gs-foot">밑줄 친 이름은 위키백과로 연결돼요. 송례는 인물 문서(송송례), 유익·분·린은 '여산 송씨' 문서에 소개돼 있어요.</p>
    </section>

    <section class="panel origin" id="o-place" aria-labelledby="h-place">
      <h3 id="h-place">여산 지역 유래</h3>
      <dl class="kv box">
        <dt>지명</dt><dd>${W('여산면', '여산(礪山)')}</dd>
        <dt>동의어</dt><dd>${W('여량현', '여량(礪良)')}</dd>
        <dt>소재지</dt><dd>${W('전라북도')} ${W('익산시')}</dd>
      </dl>
      <p>여산(礪山)은 ${W('전라북도')} ${W('익산군')}에 속해 있던 지명으로 여량(礪良)과 ${W('낭산면', '낭산(朗山)')} 두 현(縣)의 합명인데,
        두 현을 합하여 여산현(礪山縣)으로 칭하고 ${W('조선 세종', '세종')} 때 군으로 승격, 1699년(${W('조선 숙종', '숙종')} 25) 부(府)가 되었다가
        1895년 다시 여산군이 되고 1913년 익산군에 병합되어 그 일부 지역은 ${W('여산면')}으로 남아 있다.</p>
      <p>${W('여량현')}은 본래 ${W('백제')}의 ${W('지량초현', '지량초현(只良肖縣)')}이었는데, 757년(${W('신라 경덕왕', '경덕왕')} 16)에 여량으로 바뀌어
        ${W('전주시', '전주')}도독부 관내 ${W('덕은군', '덕은군(德殷郡)')}의 영현(領縣)이 되었다. 1018년(${W('고려 현종')} 9)에 전주에 속하였으며,
        1391년(${W('고려 공양왕', '공양왕')} 3)에 여량현에 감무를 설치하고 낭산현과 공촌(公村)·피제(皮堤) 부곡을 겸임하게 하였다.</p>
      <p>${W('낭산현')}은 본래 백제의 ${W('알야산현', '알야산현(閼也山縣)')}이었는데, 경덕왕 때 야산(野山)으로 바뀌어 전주도독부 관내 ${W('금마면', '금마군(金馬郡)')}(지금의 익산)의 영현이 되었다.
        940년(${W('고려 태조', '태조')} 23)에 낭산으로 고쳐 고려 시대에는 전주에 속하였다가 1400년(${W('조선 정종', '조선 정종')} 2)에 여량의 속현이 되었다.
        1404년(${W('조선 태종', '태종')} 4)에 여량의 '礪'자와 낭산의 '山'자를 따서 여산현으로 하였다.</p>
      <p>1436년(세종 18)에 태종의 왕후 ${W('원경왕후', '민씨')}의 외향(外鄕)이라 하여(${W('송선', '송선(宋璿)')}, 7세, 여량군파의 파조) 군으로 승격시키고
        ${W('충청도')}에 이관되었다가 1444년(세종 26)에 ${W('전라도')}로 복귀시켰다.
        ${W('조선 인조', '인조')} 때 이곳에 전라도 후영(後營)이 익산군에서 이설되어 ${W('임피면', '임피(臨陂)')}를 위시한 전라도 동북 지방의 10개 읍을 관할하였다.
        1699년(숙종 25) ${W('조선 단종', '단종')} 왕후 송씨(${W('정순왕후 (단종)', '정순왕후')})의 본관이라 하여 도호부로 승격시켰다.</p>
      <p>1895년(${W('조선 고종', '고종')} 32)에 군이 되어 전주부에 속하였다가 이듬해에 전라북도에 속하였으며,
        1906년에 ${W('채운면', '채운면(彩雲面)')}이 ${W('충청남도')} ${W('은진군')}으로 이속되고 1914년 행정구역 개편 때 익산군에 병합, 여산면이 되었다.
        1995년에는 ${W('이리시')}와 익산군이 통합된 새로운 ${W('익산시')} 소속이 되었다.</p>
      <p>여산은 전라도와 서울 방면 사이의 길목으로 관내에 ${W('여산 양재역', '양재역(良才驛)')}이 있었고, ${W('병자호란')} 때에는 이곳에 의병청(義兵廳)이 설치되었다.
        충청도 접경의 작지(鵲旨: 지금의 ${W('강경읍')} 까치말)에는 매년 7월 15일에 부근 지역의 양도 주민들이 모여
        ${W('수박 (무술)', '수박희(手搏戱)')}로 승부를 다투며 즐기는 풍속이 있었다.
        또한 접경 지대의 ${W('황화정', '황화정(皇華亭)')}(${W('충청남도')} ${W('논산시')} ${W('연무읍')} ${W('황화정리')})은 전라도의 신구 관찰사가 교대하는 곳이었다.</p>
      <p class="meta">출처: <a href="https://encykorea.aks.ac.kr/Article/Search/%EC%97%AC%EC%82%B0" target="_blank" rel="noopener">한국민족문화대백과사전<span class="sr-only"> (새 창)</span></a></p>
    </section>

    <section class="panel origin" id="o-hang" aria-labelledby="h-hang">
      <h3 id="h-hang">여산 송씨 지신공파(知申公派) 항렬표</h3>
      <p class="muted">○ 자리에 이름 한 글자가 들어가요. 항렬자는 금(金)·수(水)·목(木)·화(火)·토(土) 순서로 돌아가요.</p>
      <div class="table-wrap"><table class="hang">
        <caption class="sr-only">지신공파 세대별 항렬자: 세, 항렬자, 이름 위치, 오행</caption>
        <thead><tr><th scope="col">세(世)</th><th scope="col">항렬자</th><th scope="col">이름 형태</th><th scope="col">오행</th></tr></thead>
        <tbody>${HANGNYEOL.map(([se, k, h, pos, alt]) => {
          const form = (kk, hh) => (pos === '앞' ? `${kk}(${hh})○` : `○${kk}(${hh})`);
          return `<tr${alt ? ' class="alt-row"' : ''}>
          <th scope="row">${genBadge(se, 'static')}<span class="sr-only">${se}세</span></th>
          <td>${alt
            ? `<s aria-hidden="true">${k}(${h})</s><span class="sr-only">원래 ${k}(${h})에서</span> <span aria-hidden="true">→</span> <strong>${alt.k}</strong> <span lang="zh">(${alt.h})</span>으로 대체`
            : `<strong>${k}</strong> <span lang="zh">(${h})</span>`}</td>
          <td>${alt ? `<s aria-hidden="true">${form(k, h)}</s> <span aria-hidden="true">→</span> ${form(alt.k, alt.h)}` : form(k, h)} <span class="muted">· 이름 ${pos}</span>
            ${alt ? `<br><span class="muted small">${alt.note}</span>` : ''}</td>
          <td lang="zh">${OHAENG[alt ? alt.h : h] || '火'}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </section>

    <p class="meta">위키백과 링크는 문서 제목이 정확히 일치하면 그 문서로, 없으면 검색 결과로 이동해요.</p>`;

  view.querySelector('.origin-toc').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#o-"]');
    if (!a) return;
    e.preventDefault();
    const t = view.querySelector(a.getAttribute('href'));
    t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    t.querySelector('h3').tabIndex = -1;
    t.querySelector('h3').focus({ preventScroll: true });
  });
}
