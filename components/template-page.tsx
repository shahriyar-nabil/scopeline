"use client";

import { FilePlus2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PROJECTS, type Project } from "@/lib/leads";
import { quoteTotals, type Quote } from "@/lib/quotes";
import type { Template } from "@/lib/service";
import { useCrm, useMoney } from "./crm-provider";
import { checkLines, LineItems, toItems, toLines } from "./line-items";
import { RecordPage } from "./record-page";

export function TemplatePage({ id, fromQuote }: { id: string; fromQuote?: string }) {
  const { templates, quotes, leads, settings } = useCrm();
  const template = templates?.find((t) => t.id === id);
  const quote = quotes?.find((q) => q.id === fromQuote);
  return (
    <RecordPage title={template?.name ?? "New ready-made proposal"} back={{ href: "/proposals/templates", label: "ready-made proposals" }}
      state={!templates || !quotes || !leads || !settings ? "loading" : template || id === "new" ? "ready" : "missing"}
      subtitle={template ? "Changes here don’t alter proposals you have already made." : quote ? "Copied from a proposal. Give it a name and check the lines." : "Write the scope and prices once, then start new proposals from it."}>
      <TemplateForm template={template} quote={quote} />
    </RecordPage>
  );
}

function TemplateForm({ template, quote }: { template?: Template; quote?: Quote }) {
  const { leads = [], save, remove, isAdmin } = useCrm();
  const { exact, currency } = useMoney();
  const router = useRouter();
  const from = template ?? quote;
  const [name, setName] = useState(template?.name ?? "");
  const [type, setType] = useState<Project>(template?.type ?? leads.find((l) => l.id === quote?.lead_id)?.project ?? "website");
  const [notes, setNotes] = useState(from?.notes ?? "");
  const [lines, setLines] = useState(() => toLines(from?.items ?? [{ description: "", quantity: 1, price: 0 }]));
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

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
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = !name.trim() ? "Enter a name." : checkLines(lines);
    if (problem) return setStatus(problem);
    run(async () => {
      const saved = await save("templates", template?.id, { name: name.trim(), type, notes: notes.trim(), items: toItems(lines) });
      if (!template) router.replace(`/proposals/templates/${saved.id}`);
    }, "Saved.");
  }
  return (
    <form onSubmit={submit} onChange={() => setStatus("")} className="mt-6 grid items-start gap-5 xl:grid-cols-[1fr_20rem]">
      <div className="card min-w-0">
        <div className="grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} required className="field" /></label>
          <label>Type of work<select value={type} onChange={(e) => setType(e.target.value as Project)} className="field">{Object.entries(PROJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        </div>
        <LineItems title={`Scope and price, in ${currency}`} lines={lines} onChange={(next) => { setLines(next); setStatus(""); }} exact={exact} />
        <label className="block border-t border-line p-5 text-sm font-medium lg:p-6">Notes for the customer<textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="field h-24 py-2" /></label>
      </div>
      <div className="card">
        <div className="flex items-baseline justify-between gap-3 p-5"><span className="text-muted">Total before tax</span><span className="text-lg font-semibold tabular-nums">{exact(quoteTotals({ items: toItems(lines), tax_rate: 0 }).net)}</span></div>
        <div className="grid gap-2 border-t border-line p-5">
          <button disabled={busy} className="btn btn-main">{template ? "Save changes" : "Add ready-made"}</button>
          {template ? <Link href={`/proposals/new?template=${template.id}`} className="btn"><FilePlus2 size={16} />Start a proposal</Link> : <Link href={quote ? `/proposals/${quote.id}` : "/proposals/templates"} className="btn">Cancel</Link>}
          {template && isAdmin && (confirming ? <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setConfirming(false)} className="btn px-2">Keep it</button>
            <button type="button" disabled={busy} onClick={() => run(async () => { await remove("templates", template.id); router.replace("/proposals/templates"); }, "")} className="btn border-danger px-2 text-danger">Delete it</button></div>
            : <button type="button" onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>)}
          <p role="status" className="text-sm empty:hidden">{status}</p>
        </div>
      </div>
    </form>
  );
}
