"use client";

import { Check, ChevronDown, Download, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { day, shortDate } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import type { ClientMessage, ClientPage, ClientTicket } from "@/lib/public";
import { quoteTotals } from "@/lib/quotes";
import { TICKET_STATUSES, ticketNumber } from "@/lib/service";
import { store } from "@/lib/store";
import { INVOICE_STATUSES, invoiceNumber, PROJECT_STATUSES } from "@/lib/work";
import { Message } from "./ticket-page";
import { ProgressBar, Skeleton, Tag } from "./ui";

export function ClientView({ token }: { token: string }) {
  const [data, setData] = useState<ClientPage | null>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => store().clientPage(token).then((d) => { setData(d); setFailed(false); }, () => setFailed(true)), [token]);
  useEffect(() => { load(); }, [load]);
  return (
    <main data-theme="light" className="min-h-dvh bg-page p-4 text-ink sm:py-10">
      <div className="mx-auto max-w-5xl">
        {data ? <Overview data={data} send={async (m) => { await store().sendClientMessage(token, m); await load(); }} />
          : failed ? <div role="alert" className="card p-6"><h1 className="text-xl font-semibold">Couldn’t load your project</h1><button onClick={load} className="btn mt-4">Try again</button></div>
          : data === undefined ? <Skeleton className="h-[36rem]" />
          : <div className="card p-6"><h1 className="text-xl font-semibold">This page isn’t available</h1><p className="mt-1 text-muted">It may have been switched off. Please contact the people working on your project.</p></div>}
      </div>
    </main>
  );
}

type Send = (message: ClientMessage) => Promise<void>;

function Overview({ data: { project, invoices, tickets, from }, send }: { data: ClientPage; send: Send }) {
  const today = day();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const next = project.milestones.find((m) => !m.done);
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><p className="text-muted">{from.business_name}</p><h1 className="break-words text-2xl font-semibold">{project.name}</h1></div>
        <p className="text-sm text-muted">{[from.email, from.phone].filter(Boolean).join(", ")}</p>
      </header>
      <section aria-label="Progress" className="card mt-5 grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
        <div><p className="text-sm text-muted">Progress</p><div className="mt-2"><ProgressBar value={Number(project.progress)} label="Progress" /></div></div>
        <div><p className="text-sm text-muted">Status</p><p className="mt-1.5"><Tag {...PROJECT_STATUSES[project.status]} /></p></div>
        <div><p className="text-sm text-muted">Next step</p><p className="mt-1 font-semibold">{project.status === "done" ? "All finished" : next?.title ?? "To be planned"}</p></div>
        <div><p className="text-sm text-muted">Planned finish</p><p className="mt-1 font-semibold">{project.due_date ? shortDate(project.due_date) : "To be agreed"}</p></div>
      </section>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="grid min-w-0 gap-5">
          {project.milestones.length > 0 && <section className="card p-5 sm:p-6"><h2 className="font-semibold">Milestones</h2>
            <ol className="mt-3">{project.milestones.map((m, i) => (
              <li key={i} className="relative flex items-start gap-3 pb-4 last:pb-0">
                {i < project.milestones.length - 1 && <span aria-hidden className={`absolute bottom-0 left-[9px] top-5 w-0.5 ${m.done ? "bg-brand" : "bg-line"}`} />}
                <span aria-hidden className={`relative mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 ${m.done ? "border-brand bg-brand text-on-brand" : "border-muted bg-panel"}`}>{m.done && <Check size={12} strokeWidth={3.5} />}</span>
                <span className={`min-w-0 flex-1 ${m.done ? "text-muted" : ""}`}>{m.title}{m.done && <span className="sr-only">, done</span>}</span>{m.due && <span className="shrink-0 text-sm text-muted">{shortDate(m.due)}</span>}
              </li>))}</ol></section>}
          <section className="card p-5 sm:p-6"><h2 className="font-semibold">Invoices</h2>
            {invoices.length ? <ul className="mt-2 divide-y divide-line">{invoices.map((i) => (
              <li key={i.number} className="flex items-center gap-3 py-3 last:pb-0"><span className="min-w-0 flex-1">{invoiceNumber(i.number)}<span className="block"><Tag {...INVOICE_STATUSES[i.status === "sent" && i.due < today ? "late" : i.status]} label={i.status === "paid" ? "Paid" : i.due < today ? `Was due ${shortDate(i.due)}` : `Due ${shortDate(i.due)}`} /></span></span>
                <span className="font-medium tabular-nums">{moneyIn(i.currency).exact(quoteTotals(i).gross)}</span>
                <button aria-label={`Download ${invoiceNumber(i.number)}`} title="Download PDF" onClick={() => { setProblem(""); import("@/lib/quote-pdf").then((m) => m.downloadInvoice(i, from)).catch(() => setProblem("Couldn’t make the PDF. Try again.")); }} className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-page hover:text-ink"><Download size={17} /></button></li>))}</ul>
              : <p className="mt-1 text-muted">No invoices yet.</p>}
            {problem && <p role="alert" className="mt-2 text-sm text-danger">{problem}</p>}
          </section>
        </div>
        <section className="card min-w-0">
          <div className="p-5 sm:p-6"><h2 className="font-semibold">Questions and problems</h2><p className="text-muted">Write to us here, and find our answers on this page.</p><NewMessage name={name} onName={setName} send={send} /></div>
          {tickets.map((t) => <TicketRow key={t.id} ticket={t} name={name} onName={setName} send={send} />)}
        </section>
      </div>
    </>
  );
}

type Person = { name: string; onName: (name: string) => void; send: Send };

/** Holds a message until it is sent, and says what went wrong. */
function useMessage(send: Send, done: string) {
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: "", bad: false });
  async function submit(ticket: string | null, name: string) {
    const problem = !name.trim() ? "Enter your name." : !ticket && !title.trim() ? "Enter a subject." : !body.trim() ? "Write a message." : "";
    if (problem) return setStatus({ text: problem, bad: true });
    setBusy(true);
    try {
      await send({ ticket, name: name.trim(), title: title.trim(), body: body.trim() });
      setBody("");
      setTitle("");
      setStatus({ text: done, bad: false });
    } catch (e) {
      setStatus({ text: (e as Error).message, bad: true });
    }
    setBusy(false);
  }
  const edit = (set: (text: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setStatus({ text: "", bad: false }); };
  return { body, title, busy, submit, onBody: edit(setBody), onTitle: edit(setTitle), note: <p role="status" className={`text-sm empty:hidden ${status.bad ? "text-danger" : ""}`}>{status.text}</p> };
}

function NewMessage({ name, onName, send }: Person) {
  const m = useMessage(send, "Sent. We’ll answer here.");
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); m.submit(null, name); }} className="mt-4 grid gap-4 text-sm font-medium sm:grid-cols-2">
      <label>Your name<input value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" maxLength={120} className="field" /></label>
      <label>Subject<input value={m.title} onChange={m.onTitle} maxLength={200} className="field" /></label>
      <label className="sm:col-span-2">Message<textarea value={m.body} onChange={m.onBody} maxLength={4000} className="field h-24 py-2" /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button disabled={m.busy} className="btn btn-main"><Send size={16} />Send</button>{m.note}</div>
    </form>
  );
}

function TicketRow({ ticket, name, onName, send }: Person & { ticket: ClientTicket }) {
  const m = useMessage(send, "Sent.");
  return (
    <details className="group border-t border-line">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 transition-colors hover:bg-page focus-visible:-outline-offset-2 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1"><span className="block break-words font-medium">{ticket.title}</span><span className="text-sm text-muted">{ticketNumber(ticket.number)}, {shortDate(new Date(ticket.created_at))}</span></span>
        <Tag {...TICKET_STATUSES[ticket.status]} label={{ open: "With us", waiting: "Waiting for you", solved: "Solved" }[ticket.status]} /><ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <ol className="divide-y divide-line border-t border-line">
        {ticket.body && <Message name="First message" side="" at={ticket.created_at} body={ticket.body} />}
        {ticket.replies.map((r) => <Message key={r.id} name={r.name} side={r.from_client ? "" : "Project team"} at={r.created_at} body={r.body} />)}
      </ol>
      <form noValidate onSubmit={(e) => { e.preventDefault(); m.submit(ticket.id, name); }} className="grid gap-4 border-t border-line p-5 text-sm font-medium sm:px-6">
        <label className="max-w-sm">Your name<input value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" maxLength={120} className="field" /></label>
        <label>Your answer<textarea value={m.body} onChange={m.onBody} maxLength={4000} className="field h-20 py-2" /></label>
        <div className="flex flex-wrap items-center gap-3"><button disabled={m.busy} className="btn">{ticket.status === "solved" ? "Send and open again" : "Send answer"}</button>{m.note}</div>
      </form>
    </details>
  );
}
