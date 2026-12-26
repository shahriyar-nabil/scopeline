import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { sendEmail } from "@/lib/email";
import type { Lead } from "@/lib/leads";
import { reminderEmail } from "@/lib/reminders";

export const maxDuration = 60;

const hash = (s: string) => createHash("sha256").update(s).digest();

/** Run once a day by a scheduler (see vercel.json). Emails each opted-in team member their overdue follow-ups. Admins also get the ones nobody looks after. */
export async function GET(request: NextRequest) {
  const { CRON_SECRET, SUPABASE_SECRET_KEY, RESEND_API_KEY, EMAIL_FROM, APP_URL, NEXT_PUBLIC_SUPABASE_URL } = process.env;
  const given = request.headers.get("authorization") ?? "";
  if (!CRON_SECRET || !timingSafeEqual(hash(given), hash(`Bearer ${CRON_SECRET}`))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  if (!SUPABASE_SECRET_KEY || !RESEND_API_KEY || !EMAIL_FROM || !APP_URL || !NEXT_PUBLIC_SUPABASE_URL)
    return NextResponse.json({ error: "Reminder settings are missing. See .env.example." }, { status: 500 });

  // This key bypasses row level security, so every query below names the member.
  const db = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const today = new Date().toISOString().slice(0, 10);
  const notSentToday = `last_reminder_on.is.null,last_reminder_on.lt.${today}`;
  const { data: members, error } = await db.from("members").select("id,email,role,last_reminder_on").eq("reminders", true).or(notSentToday);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sent = 0, failed = 0;
  for (const { id, email, role, last_reminder_on } of members) {
    let claimed = false;
    try {
      const { data: leads, error: leadsError } = await db.from("leads").select("id,name,company,stage,follow_up")
        .or(role === "admin" ? `owner_id.eq.${id},owner_id.is.null` : `owner_id.eq.${id}`).lt("follow_up", today).not("stage", "in", "(won,lost)").order("follow_up");
      if (leadsError) throw leadsError;
      if (!leads.length) continue;

      // Mark it as sent first, so two runs on one day can't both send.
      const { data: claim, error: claimError } = await db.from("members").update({ last_reminder_on: today }).eq("id", id).or(notSentToday).select("id");
      if (claimError) throw claimError;
      if (!claim.length) continue;
      claimed = true;
      await sendEmail({ from: EMAIL_FROM, to: email, ...reminderEmail(leads as Lead[], APP_URL.replace(/\/$/, "")) }, `reminder-${id}-${today}`);
      sent++;
    } catch (e) {
      failed++;
      console.error("Reminder failed", id, (e as Error).message);
      if (claimed) await db.from("members").update({ last_reminder_on }).eq("id", id); // Let the next run try again.
    }
  }
  return NextResponse.json({ sent, failed }, { status: failed ? 500 : 200 });
}
