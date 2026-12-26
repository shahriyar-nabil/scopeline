"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { day, PROJECTS, type Lead, type Project } from "@/lib/leads";
import { addDays, PROJECT_STATUSES, usualMilestones, type ClientProject, type ProjectInput, type ProjectStatus } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { RecordPage } from "./record-page";

export function ProjectEditor({ id, leadId }: { id?: string; leadId?: string }) {
  const { projects, leads, me, settings } = useCrm();
  const project = projects?.find((p) => p.id === id);
  const lead = leads?.find((l) => l.id === leadId);
  return (
    <RecordPage title={project ? `Edit ${project.name}` : "New project"} back={{ href: "/projects", label: "projects" }}
      state={!projects || !leads || !me || !settings ? "loading" : id && !project ? "missing" : "ready"}
      subtitle={!id && (lead ? `For the deal with ${lead.name}. Check the dates and milestones, then add it.` : "Set the dates and milestones. You can add tasks afterwards.")}>
      <ProjectForm project={project} lead={lead} />
    </RecordPage>
  );
}

type Step = { key: number; title: string; due: string; done: boolean };

function ProjectForm({ project, lead }: { project?: ClientProject; lead?: Lead }) {
  const { leads = [], companies = [], members = [], invoices = [], quotes = [], me, settings, isAdmin, save, patch, remove } = useCrm();
  const router = useRouter();
  const [draft, setDraft] = useState(() => {
    const from = project ?? { name: lead ? `${lead.company || lead.name} ${PROJECTS[lead.project].toLowerCase()}` : "", company: lead?.company ?? "", lead_id: lead?.id ?? null, owner_id: lead?.owner_id ?? me?.id ?? null, type: lead?.project ?? "website", status: "planning", start_date: day(), due_date: day(60), budget: lead?.value ?? "", notes: "" };
    return { name: from.name, company: from.company, lead_id: from.lead_id ?? "", owner_id: from.owner_id ?? "", type: from.type as string, status: from.status as string, start_date: from.start_date ?? "", due_date: from.due_date ?? "", budget: String(from.budget), notes: from.notes };
  });
  const [steps, setSteps] = useState<Step[]>(() => (project?.milestones ?? usualMilestones(day(), day(60))).map((m, key) => ({ ...m, key, due: m.due ?? "" })));
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

  const change = (values: Partial<typeof draft>) => { setDraft({ ...draft, ...values }); setStatus(""); };
  const bind = (key: keyof typeof draft) => ({ className: "field", value: draft[key], onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }) });
  const editStep = (key: number, values: Partial<Step>) => { setSteps(steps.map((s) => (s.key === key ? { ...s, ...values } : s))); setStatus(""); };
  function pickLead(id: string) {
    const chosen = leads.find((l) => l.id === id);
    change({ lead_id: id, ...(chosen && { company: chosen.company, type: chosen.project, budget: String(chosen.value) }) });
  }
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (e) {
      setStatus(`That didn’t work: ${(e as Error).message}`);
      setBusy(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return setStatus("Enter a project name.");
    if (draft.start_date && draft.due_date && draft.due_date < draft.start_date) return setStatus("The deadline is before the start date.");
    if (steps.some((s) => !s.title.trim() && s.due)) return setStatus("Name every milestone that has a date.");
    const input: ProjectInput = {
      name: draft.name.trim(), company: draft.company.trim(), lead_id: draft.lead_id || null, owner_id: draft.owner_id || null, type: draft.type as Project, status: draft.status as ProjectStatus,
      start_date: draft.start_date || null, due_date: draft.due_date || null, budget: Number(draft.budget) || 0, notes: draft.notes.trim(),
      milestones: steps.filter((s) => s.title.trim()).map((s) => ({ title: s.title.trim(), due: s.due || null, done: s.done })),
      portal: project?.portal ?? false,
    };
    run(async () => {
      const saved = await save("projects", project?.id, input);
      // Invoices made from the deal's proposal before the project existed belong to it too.
      if (!project && saved.lead_id) {
        const fromDeal = new Set(quotes.filter((q) => q.lead_id === saved.lead_id).map((q) => q.id));
        for (const i of invoices) if (!i.project_id && i.quote_id && fromDeal.has(i.quote_id)) await patch("invoices", i.id, { project_id: saved.id });
      }
      router.replace(`/projects/${saved.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="mt-6 grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
      <fieldset disabled={busy} className="card grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
        <label className="sm:col-span-2">Project name<input {...bind("name")} required maxLength={160} /></label>
        <label>Deal<select {...bind("lead_id")} onChange={(e) => pickLead(e.target.value)}><option value="">No deal</option>{[...leads].sort((a, b) => a.name.localeCompare(b.name)).map((l) => <option key={l.id} value={l.id}>{[l.name, l.company].filter(Boolean).join(", ")}</option>)}</select></label>
        <label>Company<input {...bind("company")} list="project-companies" /></label>
        <label>Type<select {...bind("type")}>{Object.entries(PROJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Status<select {...bind("status")}>{Object.entries(PROJECT_STATUSES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Start date<input {...bind("start_date")} type="date" /></label>
        <label>Deadline<input {...bind("due_date")} type="date" /></label>
        <label>Owner<select {...bind("owner_id")}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label>Budget ({settings?.currency})<input {...bind("budget")} type="number" min="0" max="9999999999" step="0.01" /></label>
        <label className="sm:col-span-2">Notes<textarea {...bind("notes")} className="field h-24 py-2" /></label>
        <datalist id="project-companies">{companies.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      </fieldset>
      <div className="card">
        <fieldset disabled={busy} className="p-5 lg:p-6">
          <legend className="sr-only">Milestones</legend>
          <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Milestones</h2>
            <button type="button" disabled={!draft.start_date || !draft.due_date || draft.due_date < draft.start_date || !steps.length} className="text-sm text-brand underline disabled:text-muted disabled:no-underline"
              onClick={() => { const days = (+new Date(draft.due_date) - +new Date(draft.start_date)) / 86400_000; setSteps(steps.map((s, i) => ({ ...s, due: addDays(draft.start_date, Math.round((days * (i + 1)) / steps.length)) }))); }}>Spread dates evenly</button></div>
          <ul className="mt-3 grid gap-3">{steps.map((s, i) => (
            <li key={s.key} className="grid grid-cols-[1fr_9.5rem_2.5rem] items-center gap-2 max-sm:grid-cols-[1fr_2.5rem]">
              <input aria-label={`Milestone ${i + 1}`} value={s.title} onChange={(e) => editStep(s.key, { title: e.target.value })} className="field mt-0 max-sm:col-span-2" />
              <input aria-label={`Milestone ${i + 1} date`} type="date" value={s.due} onChange={(e) => editStep(s.key, { due: e.target.value })} className="field mt-0" />
              <button type="button" aria-label={`Remove milestone ${i + 1}`} onClick={() => setSteps(steps.filter((x) => x.key !== s.key))} className="grid size-10 place-items-center rounded-md text-muted hover:bg-page hover:text-danger"><Trash2 size={17} strokeWidth={1.75} /></button>
            </li>))}</ul>
          <button type="button" onClick={() => setSteps([...steps, { key: Math.max(-1, ...steps.map((s) => s.key)) + 1, title: "", due: "", done: false }])} className="btn mt-3"><Plus size={16} />Add milestone</button>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 lg:px-6">
          <button disabled={busy} className="btn btn-main">{project ? "Save changes" : "Add project"}</button>
          <Link href={project ? `/projects/${project.id}` : "/projects"} className="btn">Cancel</Link>
          {project && isAdmin && (confirming ? <div className="flex w-full flex-wrap items-center gap-2"><p className="w-full text-sm">Its tasks are deleted too. Invoices are kept.</p>
            <button type="button" disabled={busy} onClick={() => run(async () => { await remove("projects", project.id); router.replace("/projects"); })} className="btn border-danger text-danger">Delete project</button>
            <button type="button" onClick={() => setConfirming(false)} className="btn">Keep it</button></div>
            : <button type="button" onClick={() => setConfirming(true)} className="btn ml-auto text-danger">Delete</button>)}
          <p role="status" className="w-full text-sm empty:hidden">{status}</p>
        </div>
      </div>
    </form>
  );
}
