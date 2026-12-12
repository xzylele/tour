// TourDee: ส่งแจ้งเตือนที่ค้างในตาราง notifications ออกเป็น push (Expo) และอีเมล (Resend)
//
// ถูกเรียกจากฐานข้อมูลผ่าน pg_net ทุกครั้งที่มีแจ้งเตือนใหม่ และจาก pg_cron ทุก 1 นาที (ส่งซ้ำตัวที่ค้าง)
// deploy แบบปิด "Verify JWT" ได้ เพราะฟังก์ชันนี้ไม่รับข้อมูลจากผู้เรียก มีแต่ส่งคิวที่มีอยู่แล้ว
//
// Secrets (Dashboard → Edge Functions → Secrets):
//   RESEND_API_KEY  ไม่ตั้ง = ไม่ส่งอีเมล (push และกล่องแจ้งเตือนในแอปยังทำงาน)
//   EMAIL_FROM      เช่น "TourDee <noreply@your-domain.com>" (โดเมนต้องยืนยันใน Resend แล้ว)
// SUPABASE_URL และ SUPABASE_SERVICE_ROLE_KEY มีให้อัตโนมัติใน Edge Functions ห้ามใส่ในโค้ด

import { createClient } from 'npm:@supabase/supabase-js@2';

type Job = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  send_email: boolean;
  email: string | null;
  tokens: string[];
};

type PushTicket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const EMAIL_FROM = Deno.env.get('EMAIL_FROM');

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function emailHtml(job: Job): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5f0;font-family:Helvetica,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
  <div style="font-size:20px;font-weight:700;color:#11140f;margin-bottom:20px">TourDee</div>
  <div style="background:#ffffff;border-radius:20px;padding:24px">
    <div style="font-size:18px;font-weight:700;color:#11140f;margin-bottom:8px">${escapeHtml(job.title)}</div>
    <div style="font-size:15px;line-height:24px;color:#3a3f36">${escapeHtml(job.body)}</div>
    <div style="font-size:13px;line-height:20px;color:#7a8073;margin-top:20px">เปิดแอป TourDee เพื่อดูรายละเอียด</div>
  </div>
  <div style="font-size:12px;color:#9aa093;margin-top:16px">อีเมลนี้ส่งอัตโนมัติจาก TourDee กรุณาอย่าตอบกลับ</div>
</div></body></html>`;
}

async function sendEmail(job: Job): Promise<string> {
  if (!job.send_email) return 'skip';
  if (!RESEND_API_KEY || !EMAIL_FROM) return 'not_configured';
  if (!job.email) return 'no_email';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: EMAIL_FROM, to: [job.email], subject: job.title, html: emailHtml(job), text: job.body }),
  });
  return res.ok ? 'ok' : `error ${res.status}: ${(await res.text()).slice(0, 200)}`;
}

/** ส่ง push ทีละชุด (Expo รับสูงสุด 100 ข้อความต่อครั้ง) คืนผลต่อแจ้งเตือน */
async function sendPushes(jobs: Job[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const messages: { jobId: string; token: string; payload: Record<string, unknown> }[] = [];
  for (const job of jobs) {
    if (job.tokens.length === 0) {
      result.set(job.id, 'no_device');
      continue;
    }
    for (const token of job.tokens) {
      messages.push({
        jobId: job.id,
        token,
        payload: {
          to: token,
          title: job.title,
          body: job.body,
          sound: 'default',
          data: { url: job.url, kind: job.kind, notificationId: job.id },
        },
      });
    }
  }

  const deadTokens: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk.map((m) => m.payload)),
      });
      const json = (await res.json()) as { data?: PushTicket[]; errors?: { message: string }[] };
      chunk.forEach((m, idx) => {
        const ticket = json.data?.[idx];
        const ok = ticket?.status === 'ok';
        if (ticket?.details?.error === 'DeviceNotRegistered') deadTokens.push(m.token);
        const prev = result.get(m.jobId);
        // ส่งถึงอย่างน้อย 1 เครื่อง = ok
        if (ok || !prev) result.set(m.jobId, ok ? 'ok' : `error: ${ticket?.details?.error ?? ticket?.message ?? json.errors?.[0]?.message ?? res.status}`);
      });
    } catch (e) {
      chunk.forEach((m) => result.has(m.jobId) || result.set(m.jobId, `error: ${String(e).slice(0, 120)}`));
    }
  }

  // แอปถูกลบหรือปิดแจ้งเตือนแล้ว: ลบ token ทิ้ง
  if (deadTokens.length > 0) await supabase.from('push_tokens').delete().in('token', deadTokens);
  return result;
}

Deno.serve(async () => {
  let processed = 0;
  // วนจนคิวหมด (สูงสุด 5 รอบต่อการเรียก กันทำงานนานเกิน)
  for (let round = 0; round < 5; round++) {
    const { data, error } = await supabase.rpc('claim_notifications', { p_limit: 50 });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    const jobs = (data ?? []) as Job[];
    if (jobs.length === 0) break;

    const pushResults = await sendPushes(jobs);
    await Promise.all(
      jobs.map(async (job) => {
        let emailResult: string;
        try {
          emailResult = await sendEmail(job);
        } catch (e) {
          emailResult = `error: ${String(e).slice(0, 120)}`;
        }
        await supabase
          .from('notifications')
          .update({
            sent_at: new Date().toISOString(),
            push_result: pushResults.get(job.id) ?? 'skip',
            email_result: emailResult,
          })
          .eq('id', job.id);
      }),
    );
    processed += jobs.length;
  }
  return Response.json({ processed });
});
