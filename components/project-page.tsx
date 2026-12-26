"use client";

import { Check, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { day, PROJECTS, shortDate } from "@/lib/leads";
import { quoteTotals } from "@/lib/quotes";
import { moneyIn } from "@/lib/money";
import { minutesOf, showTime, TICKET_STATUSES, ticketNumber } from "@/lib/service";
import { INVOICE_STATUSES, invoiceNumber, invoiceState, isLate, progress, PROJECT_STATUSES, sumOf, TASK_STATUSES, type ClientProject, type ProjectStatus, type Task, type TaskStatus } from "@/lib/work";
import { CopyButton } from "./copy-button";
import { useCrm, useMoney } from "./crm-provider";
import { RecordPage, relatedRow } from "./record-page";
import { Avatar, Owner, ProgressBar, Tag } from "./ui";

export function ProjectPage({ id }: { id: string }) {
  const { projects, tasks, invoices, settings } = useCrm();
  const project = projects?.find((p) => p.id === id);
  return (
    <RecordPage title={project?.name ?? ""} back={{ href: "/projects", label: "projects" }}
      state={!projects || !tasks || !invoices || !settings ? "loading" : project ? "ready" : "missing"}
      subtitle={project && [project.company, PROJECTS[project.type]].filter(Boolean).join(", ")}>
      {project && <Details project={project} />}
    </RecordPage>
  );
}

function Details({ project }: { project: ClientProject }) {
  const { tasks: allTasks = [], invoices: allInvoices = [], quotes = [], leads = [], companies = [], members = [], times = [], tickets = [], settings, save, patch } = useCrm();
  const { whole: money } = useMoney();
  const [title, setTitle] = useState("");
  const [person, setPerson] = useState("");
  const [due, setDue] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const today = day();
  const order = Object.keys(TASK_STATUSES);
  const tasks = allTasks.filter((t) => t.project_id === project.id)
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due ?? "9").localeCompare(b.due ?? "9") || order.indexOf(a.status) - order.indexOf(b.status));
  const finished = tasks.filter((t) => t.status === "done").length;
  const invoices = allInvoices.filter((i) => i.project_id === project.id).sort((a, b) => a.number - b.number);
  const spent = minutesOf(times.filter((t) => t.project_id === project.id));
  const asked = tickets.filter((t) => t.project_id === project.id).sort((a, b) => Number(a.status === "solved") - Number(b.status === "solved") || b.number - a.number);
  const link = typeof location === "undefined" ? "" : `${location.origin}/c/${project.token}`;
  const lead = leads.find((l) => l.id === project.lead_id);
  const company = companies.find((c) => c.name.toLowerCase() === project.company.toLowerCase());
  const team = members.filter((m) => m.id === project.owner_id || tasks.some((t) => t.assignee_id === m.id));
  const done = project.status === "done";
  const late = isLate(project.due_date, done);
  // An accepted proposal that hasn't been invoiced yet is the best place to start.
  const unbilled = lead && quotes.find((q) => q.lead_id === lead.id && q.status === "accepted" && !allInvoices.some((i) => i.quote_id === q.id));

  const attempt = (action: Promise<unknown>) => { setProblem(""); return action.then(() => true, (e: Error) => { setProblem(`That didn’t work: ${e.message}`); return false; }); };
  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setProblem("Enter what needs doing.");
    setBusy(true);
    if (await attempt(save("tasks", undefined, { project_id: project.id, title: title.trim(), status: "todo", priority: "normal", assignee_id: person || null, due: due || null, notes: "" }))) setTitle("");
    setBusy(false);
  }

  return (
    <>
      <div className="card mt-5 grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.8fr] lg:p-6">
        <div><p className="text-sm text-muted">Progress</p><div className="mt-2"><ProgressBar value={progress(project, allTasks)} label="Progress" /></div></div>
        <div><p className="text-sm text-muted">Deadline</p><p className={`mt-1 text-lg font-semibold ${late ? "text-danger" : ""}`}>{project.due_date ? shortDate(project.due_date) : "None"}{late && ", late"}</p></div>
        <div><p className="text-sm text-muted">Budget</p><p className="mt-1 text-lg font-semibold tabular-nums">{money(project.budget)}</p></div>
        <div><p className="text-sm text-muted">Time spent</p><p className="mt-1 text-lg font-semibold tabular-nums"><Link href={`/time?project=${project.id}`} className="hover:underline">{showTime(spent)}</Link></p></div>
        <div className="flex items-end gap-2"><label className="min-w-0 flex-1 text-sm text-muted">Status
          <select value={project.status} onChange={(e) => attempt(patch("projects", project.id, { status: e.target.value as ProjectStatus }))} className="field">{Object.entries(PROJECT_STATUSES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <Link href={`/projects/${project.id}/edit`} className="btn"><Pencil size={15} />Edit</Link></div>
      </div>
      {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="grid min-w-0 gap-5"><section aria-labelledby="tasks-title" className="card min-w-0">
          <div className="flex items-center gap-3 p-5 pb-3 lg:px-6"><h2 id="tasks-title" className="mr-auto font-semibold">Tasks <span className="font-normal text-muted">{finished} of {tasks.length} done</span></h2><Link href={`/tasks?project=${project.id}`} className="text-sm text-brand underline">Open board</Link></div>
          <ul className="divide-y divide-line border-y border-line">
            {tasks.map((t) => <TaskRow key={t.id} task={t} today={today} onStatus={(status) => attempt(patch("tasks", t.id, { status }))} />)}
            {!tasks.length && <li className="px-5 py-4 text-muted lg:px-6">No tasks yet. Add the first one below.</li>}
          </ul>
          <form onSubmit={addTask} className="flex flex-wrap gap-2 p-5 lg:px-6">
            <input aria-label="New task" placeholder="What needs doing?" value={title} onChange={(e) => { setTitle(e.target.value); setProblem(""); }} maxLength={200} className="field mt-0 min-w-48 flex-1" />
            <select aria-label="Who will do it" value={person} onChange={(e) => setPerson(e.target.value)} className="field mt-0 w-36"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <input aria-label="Task due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="field mt-0 w-40" />
            <button disabled={busy} className="btn"><Plus size={16} />Add task</button>
          </form>
        </section>

        <section className="card p-5 lg:px-6">
          <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Support tickets</h2><Link href={`/tickets/new?project=${project.id}`} className="text-sm text-brand underline">Add ticket</Link></div>
          {asked.length ? <ul className="mt-2">{asked.map((t) => <li key={t.id}><Link href={`/tickets/${t.id}`} className={relatedRow}><span className="min-w-0"><span className="block truncate">{t.title}</span><span className="block text-sm text-muted">{ticketNumber(t.number)}</span></span><Tag {...TICKET_STATUSES[t.status]} /></Link></li>)}</ul> : <p className="mt-1 text-muted">No tickets yet.</p>}
        </section>

        <section className="card p-5 lg:px-6">
          <h2 className="font-semibold">Client page</h2>
          <p className="text-muted">{project.portal ? "Anyone with the link can see progress, sent invoices and tickets, and write to you." : "Give your client one private page with progress, invoices and a place to ask questions."}</p>
          <div className="mt-3 flex flex-wrap gap-2">{project.portal ? <><CopyButton text={link} label="Copy link" /><a href={link} target="_blank" rel="noreferrer" className="btn px-3">Open page</a><button onClick={() => attempt(patch("projects", project.id, { portal: false }))} className="btn px-3">Turn off</button></>
            : <button onClick={() => attempt(patch("projects", project.id, { portal: true }))} className="btn">Turn on client page</button>}</div>
        </section></div>

        <div className="grid min-w-0 gap-5">
          <section className="card p-5">
            <h2 className="font-semibold">Milestones</h2>
            {project.milestones.length ? <ol className="mt-3">{project.milestones.map((m, i) => (
              <li key={i} className="relative pb-4 last:pb-0">
                {i < project.milestones.length - 1 && <span aria-hidden className={`absolute bottom-0 left-[9px] top-5 w-0.5 ${m.done ? "bg-brand" : "bg-line"}`} />}
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={m.done} onChange={(e) => attempt(patch("projects", project.id, { milestones: project.milestones.map((x, n) => (n === i ? { ...x, done: e.target.checked } : x)) }))} className="peer sr-only" />
                  <span aria-hidden className={`relative mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${m.done ? "border-brand bg-brand text-on-brand" : "border-muted bg-panel"}`}>{m.done && <Check size={12} strokeWidth={3.5} />}</span>
                  <span className={`min-w-0 flex-1 ${m.done ? "text-muted" : ""}`}>{m.title}</span>
                  {m.due && <span className={`shrink-0 text-sm ${isLate(m.due, m.done || done) ? "font-medium text-danger" : "text-muted"}`}>{shortDate(m.due)}</span>}
                </label>
              </li>))}</ol> : <p className="mt-1 text-muted">No milestones. Add them under Edit.</p>}
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Invoices</h2><Link href={unbilled ? `/invoices/new?quote=${unbilled.id}` : `/invoices/new?project=${project.id}`} className="text-sm text-brand underline">Add invoice</Link></div>
            {invoices.length ? <><ul className="mt-2">{invoices.map((i) => (
              <li key={i.id}><Link href={`/invoices/${i.id}`} className={relatedRow}><span>{invoiceNumber(i.number)}<span className="block"><Tag {...INVOICE_STATUSES[invoiceState(i, today)]} /></span></span><span className="text-right tabular-nums">{moneyIn(i.currency).exact(quoteTotals(i).gross)}<span className="block text-sm text-muted">{i.paid_on ? `Paid ${shortDate(i.paid_on)}` : `Due ${shortDate(i.due)}`}</span></span></Link></li>))}</ul>
              <p className="mt-2 border-t border-line pt-3 text-sm text-muted">{sumOf(invoices.filter((i) => i.status === "paid"), settings!.currency)} paid of {sumOf(invoices, settings!.currency)} invoiced</p></>
              : <p className="mt-1 text-muted">Nothing invoiced yet.</p>}
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">People</h2>
            {team.length ? <ul className="mt-3 grid gap-3">{team.map((m) => <li key={m.id} className="flex items-center gap-3"><Avatar name={m.name} /><span>{m.name}<span className="block text-sm text-muted">{m.id === project.owner_id ? "Owner" : `${tasks.filter((t) => t.assignee_id === m.id && t.status !== "done").length} open tasks`}</span></span></li>)}</ul> : <p className="mt-1 text-muted">Nobody yet. Give the project an owner or assign a task.</p>}
            {(lead || company) && <div className="mt-4 border-t border-line pt-3 text-sm"><p className="text-muted">Customer</p><p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{lead && <Link href={`/leads?id=${lead.id}`} className="text-brand hover:underline">{lead.name}</Link>}{company && <Link href={`/companies/${company.id}`} className="text-brand hover:underline">{company.name}</Link>}</p></div>}
          </section>

          {project.notes && <section className="card p-5"><h2 className="font-semibold">Notes</h2><p className="mt-1 whitespace-pre-line break-words">{project.notes}</p></section>}
        </div>
      </div>
    </>
  );
}

function TaskRow({ task, today, onStatus }: { task: Task; today: string; onStatus: (status: TaskStatus) => void }) {
  const done = task.status === "done";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 lg:px-6">
      <Link href={`/tasks/${task.id}`} className={`min-w-0 flex-1 basis-56 break-words hover:underline ${done ? "text-muted" : "font-medium"}`}>{task.title}{task.priority === "high" && !done && <span className="ml-2 text-sm font-normal text-danger">High priority</span>}</Link>
      <span className="w-20"><Owner id={task.assignee_id} /></span>
      <span className={`w-14 text-sm ${isLate(task.due, done, today) ? "font-medium text-danger" : "text-muted"}`}>{task.due && shortDate(task.due)}</span>
      <select aria-label={`Status of ${task.title}`} value={task.status} onChange={(e) => onStatus(e.target.value as TaskStatus)} className="field mt-0 h-9 w-34 text-sm">{Object.entries(TASK_STATUSES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}</select>
    </li>
  );
}
