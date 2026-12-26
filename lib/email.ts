import { moneyIn } from "./money";
import { quoteNumber, quoteTotals } from "./quotes";
import type { Business, QuoteDocument } from "./public";

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Message = { from: string; to: string; subject: string; text: string; html: string; reply_to?: string; attachments?: { filename: string; content: string }[] };

/** Sends one email with Resend. Repeating a key within a day doesn't send twice. */
export async function sendEmail(message: Message, key: string) {
  const response = await fetch(`${process.env.RESEND_URL ?? "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(message),
  });
  if (!response.ok) throw new Error(`Email service answered ${response.status}`);
}

/** Shows the business name, but keeps the address on our verified domain. */
export function senderFor(name: string, sender: string) {
  const address = sender.match(/<([^>]+)>/)?.[1] ?? sender.trim();
  const clean = name.replace(/["\\<>\r\n]/g, " ").trim();
  return clean ? `"${clean}" <${address}>` : address;
}

export function quoteEmail(quote: QuoteDocument, from: Business, message: string, url: string) {
  const number = quoteNumber(quote.number);
  const date = quote.valid_until && new Date(`${quote.valid_until}T00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const facts = `Proposal ${number}, total ${moneyIn(quote.currency).exact(quoteTotals(quote).gross)}${date ? `, valid until ${date}` : ""}`;
  const sign = [from.business_name, from.phone, from.email].filter(Boolean);
  return {
    subject: `Proposal ${number} from ${from.business_name}`.replace(/[\r\n]+/g, " "),
    text: [message, "", facts, `View and answer it here: ${url}`, "", ...sign].join("\n"),
    html: `<div style="font-family:sans-serif;color:#121b2b;line-height:1.5;max-width:560px"><p style="white-space:pre-line">${escapeHtml(message)}</p><p><strong>${escapeHtml(facts)}</strong></p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#0b6b63;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none">View and answer your proposal</a></p>
<p style="color:#58657a">The proposal is also attached as a PDF.</p><p>${sign.map(escapeHtml).join("<br>")}</p></div>`,
  };
}
