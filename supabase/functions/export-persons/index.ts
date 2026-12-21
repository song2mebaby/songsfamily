// Supabase Edge Function: export-persons
// 관리자가 개인정보가 든 파일(구성원 명단 엑셀 kind=persons_xlsx / 전체 백업 JSON kind=backup_json)을 내려받기 전에:
//  1) 관리자인지 확인  2) 본인 비밀번호를 한 번 더 확인
//  3) 다른 관리자·슈퍼관리자에게 알림 메일 발송 (못 보내면 내려받기도 막음)
//  4) export_logs 에 기록  5) 구성원 전체 정보를 돌려줌 (엑셀 파일은 브라우저에서 만듦)
// 필요한 시크릿 (Edge Functions → Secrets):
//  SMTP_USER  보내는 Gmail 주소        SMTP_PASS  Gmail 앱 비밀번호 (16자리)
//  (선택) SMTP_HOST 기본 smtp.gmail.com, SMTP_PORT 기본 465, SMTP_FROM 보내는 이름
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const kst = (d = new Date()) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }).format(d);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: isAdmin, error: authErr } = await asCaller.rpc('is_admin');
  if (authErr || !isAdmin) return json({ error: '관리자만 사용할 수 있어요' }, 403);
  const { data: me } = await asCaller.auth.getUser();
  const user = me?.user;
  if (!user?.email) return json({ error: '로그인 정보를 확인하지 못했어요' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: prof } = await admin.from('profiles').select('display_name, provider').eq('id', user.id).maybeSingle();
  const who = prof?.display_name || user.email;
  const log = (row: Record<string, unknown>) =>
    admin.from('export_logs').insert({ user_id: user.id, user_name: who, user_email: user.email, kind, ...row });

  // 2) 비밀번호 다시 확인 (별도 세션으로 확인하고 바로 정리)
  const body = await req.json().catch(() => ({}));
  const kind = body.kind === 'backup_json' ? 'backup_json' : 'persons_xlsx';
  const what = kind === 'backup_json' ? '전체 백업(JSON)' : '구성원 명단 엑셀';
  const password = String(body.password || '');
  if (!password) return json({ error: '비밀번호를 입력해 주세요' }, 400);
  // 로그인과 같은 잠금 규칙: 최근 60분 5번 틀리면 막음 (login_attempts 공용)
  const emailLc = user.email.toLowerCase();
  const since = new Date(Date.now() - 60 * 60e3).toISOString();
  const { count: failCnt } = await admin.from('login_attempts').select('id', { count: 'exact', head: true })
    .eq('email', emailLc).eq('ok', false).gte('at', since);
  if ((failCnt ?? 0) >= 5) return json({ error: '비밀번호를 5번 틀려서 60분 동안 막혔어요. 잠시 뒤 다시 해 주세요.' }, 429);
  await admin.from('login_tickets').upsert({ user_id: user.id, expires_at: new Date(Date.now() + 30e3).toISOString() });
  const checker = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: signed, error: pwErr } = await checker.auth.signInWithPassword({ email: user.email, password });
  await admin.from('login_tickets').delete().eq('user_id', user.id);
  if (pwErr || signed?.user?.id !== user.id) {
    await log({ row_count: 0, mail_ok: false, note: '비밀번호 불일치' });
    await admin.from('login_attempts').insert({ email: emailLc, ok: false });
    const kakaoOnly = prof?.provider === 'kakao';
    return json({ error: kakaoOnly
      ? '카카오로 가입한 계정은 비밀번호가 없어요. 내 정보에서 비밀번호를 먼저 정해 주세요.'
      : '비밀번호가 맞지 않아요' }, 401);
  }
  await checker.auth.signOut({ scope: 'local' }).catch(() => {});

  // 명단
  const { data: persons, error: pErr } = await admin.from('persons').select('*');
  if (pErr) return json({ error: '구성원 정보를 불러오지 못했어요: ' + pErr.message }, 500);

  // 3) 알림 메일: 다른 관리자·슈퍼관리자 (없으면 본인에게)
  const { data: admins } = await admin.from('profiles').select('id, email, display_name, role')
    .in('role', ['admin', 'superadmin']).eq('status', 'approved');
  let to = (admins || []).filter((a) => a.id !== user.id && a.email).map((a) => a.email as string);
  if (!to.length) to = [user.email];
  to = [...new Set(to)];

  const smtpUser = Deno.env.get('SMTP_USER');
  const smtpPass = Deno.env.get('SMTP_PASS');
  if (!smtpUser || !smtpPass) {
    await log({ row_count: 0, mailed_to: to, mail_ok: false, note: '메일 설정 없음' });
    return json({ error: '알림 메일 설정(SMTP)이 아직 없어서 내려받을 수 없어요. 슈퍼관리자에게 알려 주세요.' }, 503);
  }
  const when = kst();
  const site = String(body.site || '').startsWith('https://') ? String(body.site) : '';
  try {
    const port = Number(Deno.env.get('SMTP_PORT') || 465);
    const tx = nodemailer.createTransport({
      host: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com', port, secure: port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await tx.sendMail({
      from: `"${Deno.env.get('SMTP_FROM') || '송가네 열두 모임'}" <${smtpUser}>`,
      to: smtpUser,
      bcc: to,
      subject: `[송가네 열두 모임] ${who} 관리자가 ${what}을(를) 내려받았어요`,
      text: [
        `${who} (${user.email}) 관리자가 ${what} 내려받기를 요청했어요.`,
        '',
        `· 시각: ${when} (한국 시간)`,
        kind === 'backup_json'
          ? `· 내용: 구성원 ${persons?.length ?? 0}명의 정보(연락처 포함)와 가입자 계정·글·기록 전체`
          : `· 내용: 구성원 ${persons?.length ?? 0}명의 정보 (연락처 포함)`,
        '· 확인: 비밀번호를 다시 입력해서 본인 확인을 마쳤어요.',
        '',
        '본인이나 다른 관리자가 요청한 것이 아니라면 바로 슈퍼관리자에게 알려 주세요.',
        site ? `사이트: ${site}` : '',
        '',
        '이 메일은 관리자와 슈퍼관리자에게 자동으로 보내져요.',
      ].join('\n'),
    });
  } catch (e) {
    await log({ row_count: 0, mailed_to: to, mail_ok: false, note: '메일 실패: ' + String(e).slice(0, 200) });
    return json({ error: '알림 메일을 보내지 못해서 내려받기를 멈췄어요. 잠시 뒤 다시 해 주세요.' }, 502);
  }

  // 4) 기록  5) 데이터
  await log({ row_count: persons?.length ?? 0, mailed_to: to, mail_ok: true });
  return json({ ok: true, at: when, mailed: to.length, persons });
});
