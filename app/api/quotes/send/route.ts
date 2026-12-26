import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { quoteEmail, sendEmail, senderFor } from "@/lib/email";
import { isUuid, looksLikeEmail } from "@/lib/public";
import { quoteDocument } from "@/lib/quote-pdf";
import { quoteNumber, type Quote } from "@/lib/quotes";
import type { Settings } from "@/lib/records";
import { demoMode, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

export const maxDuration = 30;
const DAILY_LIMIT = 50;
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Emails a saved proposal to its customer, as the logged-in user. */
export async function POST(request: NextRequest) {
  const { RESEND_API_KEY, EMAIL_FROM, APP_URL } = process.env;
  if (demoMode || !RESEND_API_KEY || !EMAIL_FROM || !APP_URL) return refuse("Email isn’t set up yet. The README explains how.", 503);
  const { id, message } = (await request.json().catch(() => ({}))) as { id?: unknown; message?: unknown };
  if (typeof id !== "string" || !isUuid(id) || typeof message !== "string" || !message.trim() || message.length > 4000) return refuse("Write a message to go with the proposal.");

  const jar = await cookies();
  const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: { getAll: () => jar.getAll(), setAll: (items) => items.forEach(({ name, value, options }) => jar.set(name, value, options)) },
  });
  const { data: account } = await db.auth.getUser();
  if (!account.user) return refuse("You are logged out. Log in and try again.", 401);

  // These reads follow row level security, so someone who isn't on the team finds nothing.
  const [{ data: quote, error }, { data: settings }] = await Promise.all([
    db.from("quotes").select().eq("id", id).maybeSingle<Quote>(),
    db.from("settings").select("business_name,address,email,phone,tax_number").maybeSingle<Settings>(),
  ]);
  if (error) return refuse("Couldn’t load the proposal. Try again.", 500);
  if (!quote) return refuse("This proposal no longer exists.", 404);
  if (!settings?.business_name) return refuse("Add your company name in Settings first, so the customer knows who it’s from.");
  if (!looksLikeEmail(quote.email)) return refuse("Add the customer’s email address first.");
  if (quote.status === "accepted") return refuse("The customer has already accepted this proposal.");
  if (quote.valid_until && quote.valid_until < new Date().toISOString().slice(0, 10)) return refuse("This proposal has expired. Change its valid until date first.");

  const { count, error: countError } = await db.from("quote_emails").select("id", { count: "exact", head: true }).eq("member_id", account.user.id).gt("created_at", new Date(Date.now() - 86400_000).toISOString());
  if (countError) return refuse("Couldn’t send the email. Try again.", 500);
  if ((count ?? 0) >= DAILY_LIMIT) return refuse(`You can send ${DAILY_LIMIT} proposal emails a day. Try again tomorrow.`, 429);
  const { data: attempt, error: attemptError } = await db.from("quote_emails").insert({}).select("id").single<{ id: number }>();
  if (attemptError) return refuse("Couldn’t send the email. Try again.", 500);

  // The customer's link only works once the quote is marked as sent, so do that first and undo it if sending fails.
  const { status, sent_at, sent_to, answered_at, answered_by } = quote;
  const { data: sent, error: markError } = await db.from("quotes")
    .update({ status: "sent", sent_at: new Date().toISOString(), sent_to: quote.email, answered_at: null, answered_by: "" })
    .eq("id", id).eq("updated_at", quote.updated_at).select().maybeSingle<Quote>();
  if (markError || !sent) return refuse("This proposal changed while it was being sent. Reload the page and try again.", 409);
  try {
    const pdf = await renderToBuffer(quoteDocument(sent, settings, path.join(process.cwd(), "public/fonts")));
    await sendEmail({
      from: senderFor(settings.business_name, EMAIL_FROM), to: quote.email, reply_to: looksLikeEmail(settings.email) ? settings.email : account.user.email,
      ...quoteEmail(sent, settings, message.trim(), `${APP_URL.replace(/\/$/, "")}/q/${sent.token}`),
      attachments: [{ filename: `${quoteNumber(sent.number)}.pdf`, content: pdf.toString("base64") }],
    }, `quote-${attempt.id}`);
  } catch (e) {
    console.error("Quote email failed", id, (e as Error).message);
    await db.from("quotes").update({ status, sent_at, sent_to, answered_at, answered_by }).eq("id", id);
    return refuse("The email service didn’t accept the message, so nothing was sent. Try again.", 502);
  }

  // The email has gone, so a problem here shouldn't look like a failure.
  if (sent.lead_id) {
    const [log, move] = await Promise.all([
      db.from("lead_activity").insert({ lead_id: sent.lead_id, kind: "email", body: `Sent proposal ${quoteNumber(sent.number)} to ${sent.sent_to}.\n\n${message.trim()}`.slice(0, 4000) }),
      db.from("leads").update({ stage: "proposal" }).eq("id", sent.lead_id).in("stage", ["new", "contacted", "discovery"]),
    ]);
    if (log.error ?? move.error) console.error("Quote sent, but the lead wasn't updated", id, (log.error ?? move.error)?.message);
  }
  return NextResponse.json({ ok: true });
}
