// Supabase Edge Function: login  (JWT 확인 끔 — 로그인 전에 부르는 함수)
// 이메일·비밀번호 로그인을 대신 처리하면서
//  - 최근 60분 동안 같은 이메일 또는 같은 IP 로 5번 틀리면 60분 동안 막음
//  - 성공하면 그 이메일·IP 의 실패 기록을 지우고 세션(access/refresh token)을 돌려줌
//  - Custom Access Token 훅이 확인하는 1회용 표(login_tickets)를 로그인 직전에 발급
// IP 는 원문을 저장하지 않고 해시값만 씀. 실패 기록은 24시간 뒤 지움.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MAX_FAIL = 5;
const LOCK_MIN = 60;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sha256(t: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST 만 받아요' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) return json({ error: '이메일과 비밀번호를 입력해 주세요.' }, 400);

  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || '')
    .split(',')[0].trim();
  const ipHash = ip ? await sha256((Deno.env.get('LOGIN_IP_SALT') || url) + '|' + ip) : null;

  // 오래된 기록 정리
  await admin.from('login_attempts').delete().lt('at', new Date(Date.now() - 24 * 3600e3).toISOString());

  const since = new Date(Date.now() - LOCK_MIN * 60e3).toISOString();
  const fails = async (col: 'email' | 'ip_hash', val: string | null) => {
    if (!val) return [] as string[];
    const { data } = await admin.from('login_attempts').select('at').eq(col, val).eq('ok', false)
      .gte('at', since).order('at', { ascending: false }).limit(MAX_FAIL);
    return (data || []).map((r) => r.at as string);
  };
  const lockedUntil = (list: string[]) =>
    list.length >= MAX_FAIL ? new Date(new Date(list[MAX_FAIL - 1]).getTime() + LOCK_MIN * 60e3) : null;
  const minsLeft = (d: Date) => Math.max(1, Math.ceil((d.getTime() - Date.now()) / 60e3));

  let fe = await fails('email', email);
  let fi = await fails('ip_hash', ipHash);
  const lock = [lockedUntil(fe), lockedUntil(fi)].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0];
  if (lock) {
    return json({ error: `비밀번호를 ${MAX_FAIL}번 틀려서 로그인이 잠시 막혔어요. ${minsLeft(lock)}분 뒤에 다시 해 주세요. 비밀번호가 기억나지 않으면 '비밀번호를 잊으셨나요?'를 눌러 주세요.`, locked: true, minutes: minsLeft(lock) }, 429);
  }

  // 1회용 표 발급 (가입된 이메일일 때만)
  const { data: prof } = await admin.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (prof?.id) {
    await admin.from('login_tickets').upsert({ user_id: prof.id, expires_at: new Date(Date.now() + 30e3).toISOString() });
  }

  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (prof?.id) await admin.from('login_tickets').delete().eq('user_id', prof.id);

  if (error || !data?.session) {
    const msg = error?.message || '';
    if (/confirm/i.test(msg)) return json({ error: '메일 인증을 먼저 완료해 주세요.' }, 400);
    if (!/invalid|credentials/i.test(msg)) return json({ error: '로그인하지 못했어요. 잠시 뒤 다시 해 주세요.' }, 502);
    await admin.from('login_attempts').insert({ email, ip_hash: ipHash, ok: false });
    fe = await fails('email', email);
    fi = await fails('ip_hash', ipHash);
    const used = Math.max(fe.length, fi.length);
    const left = MAX_FAIL - used;
    if (left <= 0) {
      return json({ error: `비밀번호를 ${MAX_FAIL}번 틀려서 ${LOCK_MIN}분 동안 로그인이 막혔어요. 비밀번호가 기억나지 않으면 '비밀번호를 잊으셨나요?'를 눌러 주세요.`, locked: true, minutes: LOCK_MIN }, 429);
    }
    return json({ error: `이메일 또는 비밀번호가 맞지 않아요. (남은 기회 ${left}번 · ${MAX_FAIL}번 틀리면 ${LOCK_MIN}분 동안 로그인할 수 없어요)`, left }, 401);
  }

  // 성공: 실패 기록 지우기
  await admin.from('login_attempts').delete().eq('email', email);
  if (ipHash) await admin.from('login_attempts').delete().eq('ip_hash', ipHash);
  return json({ ok: true, access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
