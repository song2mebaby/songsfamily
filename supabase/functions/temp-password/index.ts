// Supabase Edge Function: temp-password
// 관리자가 가입자에게 임시 비밀번호를 발급 (이메일 로그인 계정만)
// - 임시 비밀번호로 로그인하면 사이트가 바로 새 비밀번호를 정하게 함 (user_metadata.must_change_pw)
// - send_email: true 면 가입 이메일로 비밀번호 재설정 링크 메일도 보냄 (Supabase 인증 메일)
// SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 환경에 기본으로 들어 있음. 코드·저장소에 키를 넣지 않음
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// 헷갈리는 글자(0 O 1 l I) 뺀 임시 비밀번호: 예) song-7KpQ-x4Mz
function makeTemp() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map((n) => abc[n % abc.length]).join('');
  return `song-${s.slice(0, 4)}-${s.slice(4)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const auth = req.headers.get('Authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL')!;
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: isAdmin, error: authErr } = await asCaller.rpc('is_admin');
  if (authErr || !isAdmin) return json({ error: '관리자만 사용할 수 있어요' }, 403);

  const body = await req.json().catch(() => ({}));
  const userId = String(body.user_id || '');
  const sendEmail = !!body.send_email;
  const redirectTo = String(body.redirect_to || '');
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: '가입자를 찾을 수 없어요' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: got, error: gErr } = await admin.auth.admin.getUserById(userId);
  if (gErr || !got?.user) return json({ error: '가입자를 찾을 수 없어요' }, 404);
  const user = got.user;
  const provider = user.app_metadata?.provider;
  if (provider && provider !== 'email') return json({ error: '카카오 로그인 계정은 비밀번호가 없어요' }, 400);

  const temp = makeTemp();
  const { error: uErr } = await admin.auth.admin.updateUserById(userId, {
    password: temp,
    user_metadata: { ...(user.user_metadata || {}), must_change_pw: true },
  });
  if (uErr) return json({ error: '임시 비밀번호를 정하지 못했어요: ' + uErr.message }, 500);

  let email = { sent: false, error: '' as string };
  if (sendEmail && user.email) {
    const { error: mErr } = await admin.auth.resetPasswordForEmail(user.email, redirectTo ? { redirectTo } : undefined);
    email = mErr ? { sent: false, error: mErr.message } : { sent: true, error: '' };
  }
  return json({ ok: true, temp_password: temp, email: user.email, mail: email });
});
