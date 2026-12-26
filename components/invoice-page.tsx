"use client";

import { Check, Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { day, shortDate } from "@/lib/leads";
import { CURRENCIES, moneyIn } from "@/lib/money";
import { quoteTotals } from "@/lib/quotes";
import type { Settings } from "@/lib/records";
import { INVOICE_STATUSES, invoiceNumber, invoiceState, type ClientProject, type Invoice, type InvoiceInput } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { checkLines, LineItems, toItems, toLines, Totals } from "./line-items";
import { RecordPage } from "./record-page";
import { Tag } from "./ui";

export function InvoicePage({ id, projectId }: { id: string; projectId?: string }) {
  const { invoices, projects, leads, settings } = useCrm();
  const invoice = invoices?.find((i) => i.id === id);
  const project = projects?.find((p) => p.id === (invoice ? invoice.project_id : projectId));
  return (
    <RecordPage title={invoice ? `Invoice ${invoiceNumber(invoice.number)}` : "New invoice"} back={{ href: "/invoices", label: "invoices" }}
      state={!invoices || !projects || !leads || !settings ? "loading" : invoice || id === "new" ? "ready" : "missing"}
      subtitle={project && <>For <Link href={`/projects/${project.id}`} className="text-brand hover:underline">{project.name}</Link></>}>
      {settings && <InvoiceForm invoice={invoice} project={project} settings={settings} />}
    </RecordPage>
  );
}

function InvoiceForm({ invoice, project, settings }: { invoice?: Invoice; project?: ClientProject; settings: Settings }) {
  const { projects = [], leads = [], save, remove, isAdmin } = useCrm();
  const router = useRouter();
  const customerOf = (p?: ClientProject) => { const lead = leads.find((l) => l.id === p?.lead_id); return { customer: lead?.name ?? p?.company ?? "", company: p?.company ?? "", email: lead?.email ?? "" }; };
  const [draft, setDraft] = useState(() => {
    const from = invoice ?? { ...customerOf(project), issued: day(), due: day(14), currency: settings.currency, tax_name: settings.tax_name, tax_rate: settings.tax_rate, notes: "" };
    return { project_id: project?.id ?? "", customer: from.customer, company: from.company, email: from.email, issued: from.issued, due: from.due, currency: from.currency, tax_name: from.tax_name, tax_rate: String(from.tax_rate), notes: from.notes };
  });
  const [lines, setLines] = useState(() => toLines(invoice?.items ?? [{ description: "", quantity: 1, price: 0 }]));
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

  const locked = invoice?.status === "paid";
  const content = { ...draft, project_id: draft.project_id || null, customer: draft.customer.trim(), tax_rate: Number(draft.tax_rate) || 0, items: toItems(lines) };
  const { exact } = moneyIn(draft.currency);
  const change = (values: Partial<typeof draft>) => { setDraft({ ...draft, ...values }); setStatus(""); };
  const bind = (key: keyof typeof draft) => ({ className: "field", value: draft[key], onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }) });
  const check = () => (!content.customer ? "Enter a customer name." : checkLines(lines) || (content.due < content.issued ? "The due date is before the issue date." : ""));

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
  /** Saves what is on the page, then does something with it. */
  function saveAnd(done: string, next?: Pick<InvoiceInput, "status" | "paid_on">, after?: (saved: Invoice) => unknown) {
    const problem = check();
    if (problem) return setStatus(problem);
    const { status: state, paid_on } = next ?? invoice ?? { status: "draft" as const, paid_on: null };
    run(async () => { const saved = await save("invoices", invoice?.id, { ...content, quote_id: invoice?.quote_id ?? null, status: state, paid_on }); await after?.(saved); }, done);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); saveAnd("Saved.", undefined, (saved) => { if (!invoice) router.replace(`/invoices/${saved.id}`); }); }} className="mt-6 grid items-start gap-5 xl:grid-cols-[1fr_20rem]">
      <fieldset disabled={locked} className="card min-w-0">
        <div className="grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
          <label>Project<select {...bind("project_id")} onChange={(e) => { const p = projects.find((x) => x.id === e.target.value); change({ project_id: e.target.value, ...(p && customerOf(p)) }); }}><option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Customer<input {...bind("customer")} required /></label>
          <label>Company<input {...bind("company")} /></label>
          <label>Email<input {...bind("email")} type="email" /></label>
        </div>
        <LineItems title="What you’re billing for" lines={lines} onChange={(next) => { setLines(next); setStatus(""); }} exact={exact} />
        <label className="block border-t border-line p-5 text-sm font-medium lg:p-6">Notes and how to pay<textarea {...bind("notes")} placeholder="Bank details, payment link or reference" className="field h-24 py-2" /></label>
      </fieldset>

      <div className="card">
        {invoice && <div className="flex items-center justify-between gap-2 border-b border-line p-5"><Tag {...INVOICE_STATUSES[invoiceState(invoice)]} />{invoice.paid_on && <span className="flex items-center gap-1.5 text-sm text-muted"><Check size={16} aria-hidden className="text-[var(--s-won)]" />{shortDate(invoice.paid_on)}</span>}</div>}
        <fieldset disabled={locked} className="grid gap-4 p-5 text-sm font-medium">
          <label>Issued<input {...bind("issued")} type="date" required /></label>
          <label>Pay by<input {...bind("due")} type="date" required /></label>
          <label>Currency<select {...bind("currency")}>{Object.keys({ ...CURRENCIES, [draft.currency]: "" }).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>{draft.tax_name} (%)<input {...bind("tax_rate")} type="number" min="0" max="100" step="0.01" /></label>
        </fieldset>
        <Totals totals={quoteTotals(content)} taxName={draft.tax_name} exact={exact} />
        <div className="grid gap-2 border-t border-line p-5">
          {!locked && <button disabled={busy} className="btn btn-main">{invoice ? "Save changes" : "Add invoice"}</button>}
          {invoice?.status === "draft" && <button type="button" disabled={busy} onClick={() => saveAnd("Marked as sent.", { status: "sent", paid_on: null })} className="btn">Mark as sent</button>}
          {invoice?.status === "sent" && <button type="button" disabled={busy} onClick={() => saveAnd("Marked as paid.", { status: "paid", paid_on: day() })} className="btn"><Check size={16} />Mark as paid</button>}
          {invoice ? <button type="button" disabled={busy} className="btn"
            onClick={() => saveAnd("Saved and downloaded.", undefined, async (saved) => (await import("@/lib/quote-pdf")).downloadInvoice(saved, settings))}><Download size={16} />Download PDF</button> : <Link href={project ? `/projects/${project.id}` : "/invoices"} className="btn">Cancel</Link>}
          {invoice?.status === "sent" && <button type="button" disabled={busy} onClick={() => saveAnd("Back to a draft.", { status: "draft", paid_on: null })} className="btn">Back to draft</button>}
          {locked && <button type="button" disabled={busy} onClick={() => saveAnd("Marked as not paid.", { status: "sent", paid_on: null })} className="btn">Mark as not paid</button>}
          {invoice && isAdmin && (confirming ? <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setConfirming(false)} className="btn px-2">Keep it</button>
            <button type="button" disabled={busy} onClick={() => run(async () => { await remove("invoices", invoice.id); router.replace("/invoices"); }, "")} className="btn border-danger px-2 text-danger">Delete it</button></div>
            : <button type="button" onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>)}
          <p role="status" className="text-sm empty:hidden">{status}</p>
        </div>
      </div>
    </form>
  );
}
