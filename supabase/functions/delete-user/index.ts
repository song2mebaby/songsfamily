// Supabase Edge Function: delete-user
// 관리자가 가입자를 탈퇴 처리: 로그인 계정과 가입 정보(profiles)를 즉시 삭제
// 가계도 인물 정보·글은 남고, 작성자 연결만 비워짐. 다시 오려면 신규 가입과 같은 절차.
// SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 환경에 기본으로 들어 있음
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
  const url = Deno.env.get('SUPABASE_URL')!;
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: isAdmin, error: authErr } = await asCaller.rpc('is_admin');
  if (authErr || !isAdmin) return json({ error: '관리자만 사용할 수 있어요' }, 403);
  const { data: me } = await asCaller.auth.getUser();

  const body = await req.json().catch(() => ({}));
  const userId = String(body.user_id || '');
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: '가입자를 찾을 수 없어요' }, 400);
  if (userId === me?.user?.id) return json({ error: '본인 계정은 여기서 탈퇴 처리할 수 없어요' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: target } = await admin.from('profiles').select('id, role, display_name, email').eq('id', userId).maybeSingle();
  if (target?.role === 'admin') {
    const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin');
    if ((count ?? 0) <= 1) return json({ error: '마지막 관리자는 탈퇴 처리할 수 없어요' }, 400);
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return json({ error: '탈퇴 처리하지 못했어요: ' + error.message }, 500);
  return json({ ok: true, name: target?.display_name ?? '', email: target?.email ?? '' });
});
