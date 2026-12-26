"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { day } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import { quoteNumber, quoteTotals, type Quote } from "@/lib/quotes";
import { addDays, invoiceNumber, netOf, splitAmount } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { RecordPage } from "./record-page";

const PLANS = [[100], [50, 50], [40, 30, 30], [25, 25, 25, 25]];
const TERMS = 14; // Days to pay.

/** Turns an accepted proposal into one or more invoices. */
export function SplitInvoices({ quoteId }: { quoteId: string }) {
  const { quotes, invoices, projects } = useCrm();
  const quote = quotes?.find((q) => q.id === quoteId);
  const existing = invoices?.filter((i) => i.quote_id === quoteId) ?? [];
  return (
    <RecordPage title="Create invoices" back={{ href: "/proposals", label: "proposals" }} state={!quotes || !invoices || !projects ? "loading" : quote ? "ready" : "missing"}
      subtitle={quote && <>From proposal <Link href={`/proposals/${quote.id}`} className="text-brand hover:underline">{quoteNumber(quote.number)}</Link> for {quote.company || quote.customer}, {moneyIn(quote.currency).exact(quoteTotals(quote).gross)}</>}>
      {quote && (existing.length ? <section className="card mt-6 p-5 lg:p-6"><h2 className="font-semibold">This proposal is already invoiced</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{existing.map((i) => <li key={i.id}><Link href={`/invoices/${i.id}`} className="btn">{invoiceNumber(i.number)}</Link></li>)}</ul></section>
        : quote.status !== "accepted" ? <p className="card mt-6 p-5">The customer hasn’t accepted this proposal yet, so it can’t be invoiced.</p>
        : <SplitForm quote={quote} />)}
    </RecordPage>
  );
}

type Part = { key: number; percent: string; issued: string };

function SplitForm({ quote }: { quote: Quote }) {
  const { projects = [], addMany } = useCrm();
  const router = useRouter();
  const plan = (percents: number[]): Part[] => percents.map((p, i) => ({ key: i, percent: String(p), issued: addDays(day(), i * 30) }));
  const [parts, setParts] = useState(() => plan(PLANS[2]));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { exact } = moneyIn(quote.currency);
  const project = projects.find((p) => quote.lead_id && p.lead_id === quote.lead_id);

  const percents = parts.map((p) => Number(p.percent) || 0);
  const sum = Math.round(percents.reduce((a, b) => a + b, 0) * 100) / 100;
  const amounts = parts.length && sum === 100 ? splitAmount(netOf(quote.items), percents) : parts.map((_, i) => (netOf(quote.items) * percents[i]) / 100);
  const gross = (price: number) => quoteTotals({ items: [{ description: "", quantity: 1, price }], tax_rate: quote.tax_rate }).gross;
  const edit = (key: number, values: Partial<Part>) => { setParts(parts.map((p) => (p.key === key ? { ...p, ...values } : p))); setProblem(""); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sum !== 100) return setProblem(`The payments add up to ${sum}%. They need to add up to 100%.`);
    if (percents.some((p) => p <= 0)) return setProblem("Every payment needs a share above 0%.");
    if (parts.some((p) => !p.issued)) return setProblem("Choose a date for every payment.");
    setBusy(true);
    try {
      const number = quoteNumber(quote.number);
      await addMany("invoices", parts.map((p, i) => ({
        project_id: project?.id ?? null, quote_id: quote.id, customer: quote.customer, company: quote.company, email: quote.email, status: "draft", issued: p.issued, due: addDays(p.issued, TERMS), paid_on: null,
        currency: quote.currency, tax_name: quote.tax_name, tax_rate: Number(quote.tax_rate), notes: "",
        // One payment for everything keeps the proposal's own lines.
        items: parts.length === 1 ? quote.items : [{ description: `Proposal ${number}, payment ${i + 1} of ${parts.length} (${percents[i]}%)`, quantity: 1, price: amounts[i] }],
      })));
      router.replace(project ? `/projects/${project.id}` : "/invoices");
    } catch (e) {
      setProblem(`That didn’t work: ${(e as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mt-6">
      <fieldset disabled={busy} className="p-5 lg:p-6">
        <legend className="sr-only">Payments</legend>
        <h2 className="font-semibold">How will they pay?</h2>
        <div className="mt-3 flex flex-wrap gap-2">{PLANS.map((p) => (
          <button key={p.join()} type="button" aria-pressed={p.join() === percents.join()} onClick={() => { setParts(plan(p)); setProblem(""); }} className="btn aria-pressed:border-brand aria-pressed:bg-pick aria-pressed:text-brand">{p.length === 1 ? "All at once" : p.map((n) => `${n}%`).join(" / ")}</button>))}</div>
        <ul className="mt-5 divide-y divide-line border-y border-line">{parts.map((p, i) => (
          <li key={p.key} className="grid items-end gap-3 py-4 text-sm font-medium max-sm:grid-cols-2 sm:grid-cols-[1fr_7rem_10rem_9rem_2.5rem]">
            <p className="self-center text-base max-sm:col-span-2">Payment {i + 1}<span className="block text-sm font-normal text-muted">{p.issued && `Pay by ${new Date(`${addDays(p.issued, TERMS)}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}</span></p>
            <label>Share (%)<input type="number" min="0" max="100" step="0.01" value={p.percent} onChange={(e) => edit(p.key, { percent: e.target.value })} className="field" /></label>
            <label>Invoice date<input type="date" value={p.issued} onChange={(e) => edit(p.key, { issued: e.target.value })} className="field" /></label>
            <p className="flex h-10 items-center text-base font-semibold tabular-nums sm:justify-end">{exact(gross(amounts[i]))}</p>
            <button type="button" aria-label={`Remove payment ${i + 1}`} disabled={parts.length === 1} onClick={() => setParts(parts.filter((x) => x.key !== p.key))} className="grid size-10 place-items-center rounded-md text-muted hover:bg-page hover:text-danger disabled:opacity-40"><Trash2 size={17} strokeWidth={1.75} /></button>
          </li>))}</ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={() => setParts([...parts, { key: Math.max(...parts.map((p) => p.key)) + 1, percent: String(Math.max(0, 100 - sum)), issued: addDays(parts.at(-1)!.issued || day(), 30) }])}><Plus size={16} />Add payment</button>
          <p className={`ml-auto tabular-nums ${sum === 100 ? "text-muted" : "text-danger"}`}>{sum}% of {exact(quoteTotals(quote).gross)}</p>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 lg:px-6">
        <button disabled={busy} className="btn btn-main">{parts.length === 1 ? "Create invoice" : `Create ${parts.length} invoices`}</button>
        <Link href={project ? `/projects/${project.id}` : `/proposals/${quote.id}`} className="btn">Cancel</Link>
        <p role="status" className="text-sm">{problem || "They start as drafts, so you can check them first."}</p>
      </div>
    </form>
  );
}
