// Supabase Edge Function: buly
// buly.kr 단축 URL 만들기 (관리자만)
// 시크릿: BULY_PARTNER_API_ID (buly 발급 API 코드), BULY_CUSTOMER_ID (회원 아이디, 없으면 아래 기본값)
// 코드·저장소에는 API 코드를 넣지 않음
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: isAdmin, error: authErr } = await sb.rpc('is_admin');
  if (authErr || !isAdmin) return json({ error: '관리자만 사용할 수 있어요' }, 403);

  const apiId = Deno.env.get('BULY_PARTNER_API_ID');
  const customerId = Deno.env.get('BULY_CUSTOMER_ID') ?? '37403678';
  if (!apiId) return json({ error: 'Supabase Edge Function 시크릿에 BULY_PARTNER_API_ID 가 없어요' }, 500);

  const body = await req.json().catch(() => ({}));
  const orgUrl = String(body.org_url || '');
  if (!/^https?:\/\//.test(orgUrl)) return json({ error: '올바른 주소가 아니에요' }, 400);

  const params = new URLSearchParams({ customer_id: customerId, partner_api_id: apiId, org_url: orgUrl });
  try {
    const r = await fetch('https://www.buly.kr/api/shoturl.siso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const text = await r.text();
    let res: any;
    try { res = JSON.parse(text); } catch { return json({ error: 'buly 응답을 읽지 못했어요', raw: text.slice(0, 300) }, 502); }
    if (res.result !== 'Y' || !res.url) return json({ error: res.message || 'buly 단축 실패', raw: res }, 502);

    // 만든 링크를 기록 (관리 화면 목록용)
    await sb.from('short_links').insert({ org_url: orgUrl, short_url: res.url, title: body.title || null });
    return json({ url: res.url, message: res.message });
  } catch (e) {
    return json({ error: 'buly 연결 오류: ' + (e as Error).message }, 502);
  }
});
