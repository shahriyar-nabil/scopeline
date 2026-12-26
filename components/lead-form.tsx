"use client";

import Link from "next/link";
import { useState } from "react";
import { PROJECTS, SOURCES, STAGES, type Lead, type LeadInput, type Project, type Source, type Stage } from "@/lib/leads";
import { useCrm } from "./crm-provider";

type Props = { lead?: Lead; onSave: (input: LeadInput) => Promise<void>; onDelete?: () => Promise<void> };

export function LeadForm({ lead, onSave, onDelete }: Props) {
  const { companies, me, members = [], settings } = useCrm();
  const [draft, setDraft] = useState({
    name: lead?.name ?? "", company: lead?.company ?? "", email: lead?.email ?? "", phone: lead?.phone ?? "",
    owner_id: (lead ? lead.owner_id : me?.id) ?? "", project: lead?.project ?? "other", city: lead?.city ?? "", source: lead?.source ?? "website", stage: lead?.stage ?? "new",
    value: String(lead?.value ?? ""), follow_up: lead?.follow_up ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

  const bind = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setDraft({ ...draft, [key]: e.target.value });
      setStatus("");
    },
    className: "field",
  });

  async function run(action: () => Promise<void>, done: string) {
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
    const name = draft.name.trim();
    if (!name) return setStatus("Enter a name.");
    run(() => onSave({
      ...draft, name, company: draft.company.trim(), email: draft.email.trim(), phone: draft.phone.trim(), city: draft.city.trim(),
      owner_id: draft.owner_id || null, project: draft.project as Project, source: draft.source as Source, stage: draft.stage as Stage, value: Number(draft.value) || 0, follow_up: draft.follow_up || null,
    }), "Saved.");
  }

  return (
    <form onSubmit={submit} className="card mt-6">
      <fieldset disabled={busy} className="grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
        <label className="sm:col-span-2">Name<input {...bind("name")} required maxLength={120} /></label>
        <label>Company<input {...bind("company")} list="company-names" /></label>
        <label>Email<input {...bind("email")} type="email" /></label>
        <label>Phone<input {...bind("phone")} type="tel" /></label>
        <label>City<input {...bind("city")} /></label>
        <label>Project<select {...bind("project")}>{Object.entries(PROJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Source<select {...bind("source")}>{Object.entries(SOURCES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Stage<select {...bind("stage")}>{Object.entries(STAGES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Estimated value ({settings?.currency})<input {...bind("value")} type="number" min="0" max="9999999999" step="0.01" /></label>
        <label>Next follow-up<input {...bind("follow_up")} type="date" /></label>
        <label>Owner<select {...bind("owner_id")}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <datalist id="company-names">{companies?.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 lg:px-6">
        <button disabled={busy} className="btn btn-main">{lead ? "Save changes" : "Add lead"}</button>
        {!lead && <Link href="/leads" className="btn">Cancel</Link>}
        {onDelete && !confirming && <button type="button" onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>}
        {onDelete && confirming && <>
          <button type="button" disabled={busy} onClick={() => run(onDelete, "")} className="btn border-danger text-danger">Delete lead and notes</button>
          <button type="button" onClick={() => setConfirming(false)} className="btn">Keep it</button>
        </>}
        <p role="status" className="text-sm">{status}</p>
      </div>
    </form>
  );
}
