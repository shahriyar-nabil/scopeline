"use client";

import { Check, Download, Files, Mail, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { day, shortDate, type Lead } from "@/lib/leads";
import { QUOTE_STATUSES, quoteNumber, quoteTotals, type Quote, type QuoteInput, type QuoteStatus } from "@/lib/quotes";
import { CURRENCIES, moneyIn } from "@/lib/money";
import type { Settings } from "@/lib/records";
import type { Template } from "@/lib/service";
import { demoMode } from "@/lib/supabase";
import { CopyButton } from "./copy-button";
import { useCrm } from "./crm-provider";
import { checkLines, LineItems, toItems, toLines, Totals } from "./line-items";
import { RecordPage } from "./record-page";

export function QuotePage({ id, leadId, templateId }: { id: string; leadId?: string; templateId?: string }) {
  const { quotes, leads, settings, templates } = useCrm();
  const isNew = id === "new";
  const quote = quotes?.find((q) => q.id === id);
  const lead = leads?.find((l) => l.id === (quote ? quote.lead_id : leadId));
  return (
    <RecordPage title={quote ? `Proposal ${quoteNumber(quote.number)}` : "New proposal"} back={{ href: "/proposals", label: "proposals" }}
      state={!quotes || !leads || !settings || !templates ? "loading" : quote || isNew ? "ready" : "missing"}
      subtitle={lead && <>For the deal with <Link href={`/leads?id=${lead.id}`} className="text-brand hover:underline">{lead.name}</Link></>}>
      {settings && <QuoteForm quote={quote} lead={lead} settings={settings} start={isNew ? templates?.find((t) => t.id === templateId) : undefined} />}
    </RecordPage>
  );
}

function QuoteForm({ quote, lead, settings, start }: { quote?: Quote; lead?: Lead; settings: Settings; start?: Template }) {
  const { leads = [], templates = [], save, remove, sendQuote, isAdmin } = useCrm();
  const router = useRouter();
  const [draft, setDraft] = useState({
    lead_id: quote?.lead_id ?? lead?.id ?? "", customer: quote?.customer ?? lead?.name ?? "", company: quote?.company ?? lead?.company ?? "", email: quote?.email ?? lead?.email ?? "",
    issued: quote?.issued ?? day(), valid_until: quote ? quote.valid_until ?? "" : day(30), currency: quote?.currency ?? settings.currency, tax_name: quote?.tax_name ?? settings.tax_name, tax_rate: String(quote?.tax_rate ?? settings.tax_rate), notes: quote?.notes ?? start?.notes ?? "",
  });
  const [lines, setLines] = useState(() => toLines(quote?.items ?? start?.items ?? [{ description: "", quantity: 1, price: lead?.value ?? 0 }]));
  const [from, setFrom] = useState(start?.id ?? "");
  // Set only while the user has picked a new status, so saving can't overwrite an answer the customer has just given.
  const [picked, setPicked] = useState<QuoteStatus>();
  const [message, setMessage] = useState<string>(); // Set while the email panel is open.
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

  const current = picked ?? quote?.status ?? "draft";
  const locked = !!quote?.answered_at && quote.status === "accepted" && current === "accepted";
  const link = quote && typeof location !== "undefined" ? `${location.origin}/q/${quote.token}` : "";

  const input: QuoteInput = {
    ...draft, status: current, customer: draft.customer.trim(), lead_id: draft.lead_id || null, valid_until: draft.valid_until || null, tax_rate: Number(draft.tax_rate) || 0,
    items: toItems(lines),
  };
  const totals = quoteTotals(input);
  const { exact } = moneyIn(draft.currency);
  const change = (values: Partial<typeof draft>) => { setDraft({ ...draft, ...values }); setStatus(""); };
  const bind = (key: keyof typeof draft) => ({ className: "field", value: draft[key], onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }) });

  function pickLead(id: string) {
    const chosen = leads.find((l) => l.id === id);
    change({ lead_id: id, ...(chosen && { customer: chosen.name, company: chosen.company, email: chosen.email }) });
  }
  /** Fills in a ready-made proposal. Its prices are in the company's currency. */
  function pickTemplate(id: string) {
    const chosen = templates.find((t) => t.id === id);
    setFrom(id);
    setLines(toLines(chosen?.items ?? [{ description: "", quantity: 1, price: lead?.value ?? 0 }]));
    change({ notes: chosen?.notes ?? "", ...(chosen && { currency: settings.currency }) });
  }
  function check() {
    if (!input.customer) return "Enter a customer name.";
    if (checkLines(lines)) return checkLines(lines);
    if (input.valid_until && input.valid_until < input.issued) return "The valid until date is before the issue date.";
    return "";
  }
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus(done);
    } catch (e) {
      setStatus(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  async function saveQuote() {
    const { status: _, ...rest } = input;
    const saved = await save("quotes", quote?.id, picked || !quote ? input : (rest as QuoteInput));
    setPicked(undefined);
    return saved;
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = check();
    if (problem) return setStatus(problem);
    run(async () => {
      const saved = await saveQuote();
      if (!quote) router.replace(`/proposals/${saved.id}`);
    }, "Saved.");
  }
  function download() {
    const problem = check();
    if (!quote || problem) return setStatus(problem);
    run(async () => {
      const saved = await saveQuote(); // The PDF always matches what is saved.
      const { downloadQuote } = await import("@/lib/quote-pdf");
      await downloadQuote(saved, settings);
    }, "Saved and downloaded.");
  }
  function openEmail() {
    const problem = check() || (!input.email.trim() && "Add the customer’s email address first.");
    if (problem) return setStatus(problem);
    setStatus("");
    setMessage(`Hi ${input.customer.split(/\s+/)[0]},\n\nHere is our proposal for your project. You can read it and accept it online, or reply to this email with any questions.\n\nThanks`);
  }
  function send() {
    const problem = check() || (!message?.trim() && "Write a message to go with the proposal.");
    if (!quote || problem) return setStatus(problem || "");
    run(async () => {
      await saveQuote(); // The email always matches what is saved.
      await sendQuote(quote.id, message!.trim());
      setMessage(undefined);
    }, demoMode ? "Marked as sent. Open the customer’s page to try it." : `Sent to ${input.email}.`);
  }

  return (
    <form onSubmit={submit} className="mt-6 grid items-start gap-5 xl:grid-cols-[1fr_20rem]">
      <fieldset disabled={locked} className="card min-w-0">
        {!quote && templates.length > 0 && <label className="block border-b border-line p-5 text-sm font-medium lg:px-6">Start from<select value={from} onChange={(e) => pickTemplate(e.target.value)} className="field"><option value="">A blank proposal</option>{[...templates].sort((a, b) => a.name.localeCompare(b.name)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <span className="mt-1.5 block font-normal text-muted">Choosing one replaces the lines and notes below.</span></label>}
        <div className="grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
          <label>Deal<select {...bind("lead_id")} onChange={(e) => pickLead(e.target.value)}><option value="">No deal</option>{[...leads].sort((a, b) => a.name.localeCompare(b.name)).map((l) => <option key={l.id} value={l.id}>{[l.name, l.company].filter(Boolean).join(", ")}</option>)}</select></label>
          <label>Customer<input {...bind("customer")} required /></label>
          <label>Company<input {...bind("company")} /></label>
          <label>Email<input {...bind("email")} type="email" /></label>
        </div>
        <LineItems title="Scope and price" lines={lines} onChange={(next) => { setLines(next); setStatus(""); }} exact={exact} />
        <label className="block border-t border-line p-5 text-sm font-medium lg:p-6">Notes for the customer<textarea {...bind("notes")} className="field h-24 py-2" /></label>
      </fieldset>

      <div className="card">
        {quote?.answered_at && <p className="flex items-start gap-2 border-b border-line p-5 text-sm">{quote.status === "accepted" && <Check size={18} aria-hidden className="shrink-0 text-[var(--s-won)]" />}
          <span>{quote.status === "accepted" ? "Accepted" : "Declined"} online by {quote.answered_by} on {shortDate(new Date(quote.answered_at))}.{locked && " To change this proposal, set its status to draft."}</span></p>}
        <div className="grid gap-4 p-5 text-sm font-medium">
          <label>Status<select className="field" value={current} onChange={(e) => { setPicked(e.target.value as QuoteStatus); setStatus(""); }}>{Object.entries(QUOTE_STATUSES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Issued<input {...bind("issued")} disabled={locked} type="date" required /></label>
          <label>Valid until<input {...bind("valid_until")} disabled={locked} type="date" /></label>
          <label>Currency<select {...bind("currency")} disabled={locked}>{Object.keys({ ...CURRENCIES, [draft.currency]: "" }).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>{draft.tax_name} (%)<input {...bind("tax_rate")} disabled={locked} type="number" min="0" max="100" step="0.01" /></label>
        </div>
        <Totals totals={totals} taxName={draft.tax_name} exact={exact} />
        {quote && message !== undefined ? <section aria-label="Email this proposal" className="grid gap-3 border-t border-line p-5">
          <h2 className="font-semibold">Email this proposal</h2>
          <p className="break-words text-sm text-muted">{demoMode ? `The demo doesn’t send email. This marks the proposal as sent, so you can try the page ${input.customer} would open.` : `Goes to ${input.email} with the PDF and a link to accept it.`}</p>
          <label className="text-sm font-medium">Message<textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3800} className="field h-48 py-2" /></label>
          <button type="button" disabled={busy} onClick={send} className="btn btn-main"><Mail size={16} />{demoMode ? "Mark as sent" : "Send email"}</button>
          <button type="button" onClick={() => setMessage(undefined)} className="btn">Cancel</button>
          <p role="status" className="text-sm empty:hidden">{status}</p>
        </section> : <div className="grid gap-2 border-t border-line p-5">
          <button disabled={busy} className="btn btn-main">{quote ? "Save changes" : "Add proposal"}</button>
          {quote && quote.status !== "accepted" && <button type="button" disabled={busy} onClick={openEmail} className="btn"><Mail size={16} />{quote.sent_at ? "Email again" : "Email to customer"}</button>}
          {quote?.status === "accepted" && <Link href={`/invoices/new?quote=${quote.id}`} className="btn"><ReceiptText size={16} />Create invoices</Link>}
          {quote ? <button type="button" disabled={busy} onClick={download} className="btn"><Download size={16} />Download PDF</button> : <Link href={lead ? `/leads?id=${lead.id}` : "/proposals"} className="btn">Cancel</Link>}
          {quote && <Link href={`/proposals/templates/new?from=${quote.id}`} className="btn"><Files size={16} />Save as ready-made</Link>}
          {quote && isAdmin && (confirming ? <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setConfirming(false)} className="btn px-2">Keep it</button>
            <button type="button" disabled={busy} onClick={() => run(async () => { await remove("quotes", quote.id); router.replace("/proposals"); }, "")} className="btn border-danger px-2 text-danger">Delete it</button></div>
            : <button type="button" onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>)}
          <p role="status" className="text-sm empty:hidden">{status}</p>
        </div>}
        {quote && quote.status !== "draft" && message === undefined && <div className="border-t border-line p-5">
          <h2 className="font-semibold">Customer’s page</h2>
          <p className="break-words text-sm text-muted">{quote.sent_at ? `Sent ${shortDate(new Date(quote.sent_at))} to ${quote.sent_to}` : "Anyone with the link can read and answer this proposal."}</p>
          <div className="mt-3 flex flex-wrap gap-2"><CopyButton text={link} label="Copy link" /><a href={link} target="_blank" rel="noreferrer" className="btn px-3">Open page</a></div>
        </div>}
      </div>
    </form>
  );
}
