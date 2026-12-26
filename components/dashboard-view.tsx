"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { day, isClosed, leadsPerWeek, shortDate, STAGES, total, type Stage } from "@/lib/leads";
import type { Data } from "@/lib/records";
import { moneyIn } from "@/lib/money";
import { quoteTotals } from "@/lib/quotes";
import { invoiceNumber, invoiceState, isLate, progress, sumOf, type Task, type TaskStatus } from "@/lib/work";
import { useCrm, useMoney } from "./crm-provider";
import { Avatar, CountUp, LoadError, Owner, ProgressBar, Skeleton, StageTag } from "./ui";

const tip = "pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-sm text-panel opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100";
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as const },
});

export function DashboardView() {
  const { leads, events, projects, tasks, invoices, me, settings, error } = useCrm();
  if (error) return <LoadError />;
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-5 text-2xl font-semibold">Dashboard</h1>
        {leads && events && projects && tasks && invoices && me && settings ? <Content {...{ leads, events, projects, tasks, invoices }} myId={me.id} currency={settings.currency} /> : (
          <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]" role="status" aria-label="Loading">
            <Skeleton className="h-28 lg:col-span-2" /><Skeleton className="h-96" /><Skeleton className="h-96" /><Skeleton className="h-60" /><Skeleton className="h-60" />
          </div>
        )}
      </div>
    </main>
  );
}

type ContentProps = Pick<Data, "leads" | "events" | "projects" | "tasks" | "invoices"> & { myId: string; currency: string };

function Content({ leads, events, projects, tasks, invoices, myId, currency }: ContentProps) {
  const { whole: money } = useMoney();
  const today = day();
  const open = leads.filter((l) => !isClosed(l));
  const won = leads.filter((l) => l.stage === "won");
  const due = open.filter((l) => l.follow_up && l.follow_up <= today).sort((a, b) => a.follow_up!.localeCompare(b.follow_up!));
  const stages = (["new", "contacted", "discovery", "proposal"] satisfies Stage[]).map((id) => {
    const inStage = open.filter((l) => l.stage === id);
    return { id, count: inStage.length, value: total(inStage) };
  });
  const biggest = Math.max(1, ...stages.map((s) => s.value));
  const upcoming = events.filter((e) => e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99")).slice(0, 5);
  const openProjects = projects.filter((p) => p.status !== "done").sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  const lateProjects = openProjects.filter((p) => isLate(p.due_date, false, today)).length;
  const unpaid = invoices.filter((i) => i.status === "sent").sort((a, b) => a.due.localeCompare(b.due));
  const late = unpaid.filter((i) => invoiceState(i, today) === "late");
  const stats = [
    { label: "Open pipeline", href: "/deals", value: <CountUp value={total(open)} format={money} />, note: `${open.length} open leads` },
    { label: "Won so far", href: "/reports", value: <CountUp value={total(won)} format={money} />, note: `${won.length} deals` },
    { label: "Open projects", href: "/projects", value: <CountUp value={openProjects.length} />, note: lateProjects ? `${lateProjects} past the deadline` : "All on time", alert: lateProjects > 0 },
    { label: "Waiting for payment", href: "/invoices", value: sumOf(unpaid, currency), note: late.length ? `${sumOf(late, currency)} late` : "Nothing late", alert: late.length > 0 },
  ];
  const weeks = leadsPerWeek(leads);
  const busiest = Math.max(1, ...weeks.map((w) => w.count));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <motion.ul {...rise(0)} className="card grid grid-cols-2 overflow-hidden lg:col-span-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {stats.map((s) => <li key={s.label}><Link href={s.href} className="block h-full px-4 py-4 sm:px-6 sm:py-5 transition-colors hover:bg-page focus-visible:-outline-offset-2">
          <span className="block text-sm text-muted">{s.label}</span><span className="mt-1 block break-words text-xl font-semibold tabular-nums sm:text-2xl">{s.value}</span><span className={`mt-1 block text-sm ${s.alert ? "text-danger" : "text-muted"}`}>{s.note}</span></Link></li>)}
      </motion.ul>

      <MyTasks tasks={tasks.filter((t) => t.assignee_id === myId)} projects={projects} today={today} />

      <motion.section {...rise(0.08)} className="card p-6">
        <h2 className="text-base font-semibold">Follow up today</h2>
        {due.length ? (
          <ul className="-mx-3 mt-3">
            {due.slice(0, 5).map((l, i) => (
              <motion.li key={l.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.06 }}>
                <Link href={`/leads?id=${l.id}`} className="flex items-center gap-3 rounded-lg p-3 transition-colors hover:bg-page">
                  <Avatar name={l.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{l.name}</span>
                    <span className="flex flex-wrap gap-x-3"><StageTag stage={l.stage} /><Owner id={l.owner_id} /></span>
                  </span>
                  <span className={`text-sm ${l.follow_up! < today ? "font-semibold text-danger" : "text-muted"}`}>
                    {l.follow_up! < today ? `Due ${shortDate(l.follow_up!)}` : "Today"}
                  </span>
                </Link>
              </motion.li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">Nobody is waiting on you today.</p>}
        {due.length > 5 && <Link href="/leads" className="mt-2 inline-block underline">See all {due.length}</Link>}
      </motion.section>

      <motion.section {...rise(0.12)} className="card p-6">
        <CardHeading title="Projects" href="/projects" link="All projects" />
        {openProjects.length ? <ul className="-mx-3 mt-2">{openProjects.slice(0, 5).map((p) => (
          <li key={p.id}><Link href={`/projects/${p.id}`} className="grid items-center gap-x-6 gap-y-1 rounded-lg p-3 transition-colors hover:bg-page sm:grid-cols-[minmax(0,1fr)_12rem_6rem] lg:grid-cols-[minmax(0,1fr)_6rem] xl:grid-cols-[minmax(0,1fr)_12rem_6rem]">
            <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-sm text-muted">{p.company}</span></span>
            <span className="lg:max-xl:order-last lg:max-xl:col-span-2"><ProgressBar value={progress(p, tasks)} label={`Progress of ${p.name}`} /></span>
            <span className={`text-sm sm:text-right ${isLate(p.due_date, false, today) ? "font-semibold text-danger" : "text-muted"}`}>{p.due_date ? `Due ${shortDate(p.due_date)}` : "No deadline"}</span></Link></li>))}</ul>
          : <p className="mt-3 text-muted">No open projects. Create one from a deal you have won.</p>}
      </motion.section>

      <motion.section {...rise(0.16)} className="card p-6">
        <CardHeading title="Unpaid invoices" href="/invoices" link="All invoices" />
        {unpaid.length ? <ul className="-mx-3 mt-2">{unpaid.slice(0, 5).map((i) => (
          <li key={i.id}><Link href={`/invoices/${i.id}`} className="flex items-center justify-between gap-3 rounded-lg p-3 transition-colors hover:bg-page">
            <span className="min-w-0"><span className="block truncate font-medium">{i.company || i.customer}</span><span className="block text-sm text-muted">{invoiceNumber(i.number)}</span></span>
            <span className="shrink-0 text-right"><span className="block tabular-nums">{moneyIn(i.currency).exact(quoteTotals(i).gross)}</span><span className={`block text-sm ${invoiceState(i, today) === "late" ? "font-semibold text-danger" : "text-muted"}`}>Due {shortDate(i.due)}</span></span></Link></li>))}</ul>
          : <p className="mt-3 text-muted">Everything you have sent is paid.</p>}
      </motion.section>

      <motion.section {...rise(0.2)} className="card p-6">
        <h2 className="text-base font-semibold">Open pipeline by stage</h2>
        <ul className="mt-6 grid gap-5">
          {stages.map((s, i) => (
            <li key={s.id} tabIndex={0} className="group relative">
              <div className="mb-1.5 flex justify-between gap-4">
                <span>{STAGES[s.id]}</span><span className="tabular-nums">{money(s.value)}</span>
              </div>
              <div className="h-3 rounded-r bg-page">
                <div className="grow-x h-full rounded-r bg-brand transition-[width,filter] duration-500 group-hover:brightness-110"
                  style={{ width: `${(s.value / biggest) * 100}%`, animationDelay: `${0.15 + i * 0.08}s` }} />
              </div>
              <span className={`${tip} -top-3 left-1/2 -translate-x-1/2`}>
                {s.count} {s.count === 1 ? "lead" : "leads"}{s.count > 0 && `, ${money(s.value / s.count)} on average`}
              </span>
            </li>
          ))}
        </ul>
      </motion.section>

      <motion.section {...rise(0.24)} className="card p-6">
        <h2 className="text-base font-semibold">Next on the calendar</h2>
        {upcoming.length ? (
          <ul className="-mx-3 mt-2">{upcoming.map((e) => (
            <li key={e.id}>
              <Link href={`/calendar/${e.id}`} className="flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-page">
                <span className="truncate">{e.title}</span>
                <span className="shrink-0 text-sm tabular-nums text-muted">{e.date === today ? "Today" : shortDate(e.date)}{e.time && `, ${e.time.slice(0, 5)}`}</span>
              </Link>
            </li>))}</ul>
        ) : <p className="mt-3 text-muted">Nothing planned yet.</p>}
      </motion.section>

      <motion.section {...rise(0.28)} className="card p-6 lg:col-span-2">
        <h2 className="text-base font-semibold">New leads, last 8 weeks</h2>
        <ul className="mt-6 flex h-44 border-b border-line">
          {weeks.map((w, i) => (
            <li key={i} tabIndex={0} className="group relative flex flex-1 flex-col items-center justify-end">
              <span className="mb-1 text-sm tabular-nums">{w.count}</span>
              <div className="grow-y w-6 rounded-t bg-brand transition-[height,filter] duration-500 group-hover:brightness-110"
                style={{ height: `${(w.count / busiest) * 80}%`, animationDelay: `${0.25 + i * 0.05}s` }} />
              <span className={`${tip} bottom-full ${i < 2 ? "left-0" : i > 5 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                {shortDate(w.from)} to {shortDate(w.last)}: {w.count} {w.count === 1 ? "lead" : "leads"}
              </span>
            </li>
          ))}
        </ul>
        <div aria-hidden className="mt-2 flex text-center text-xs text-muted">
          {weeks.map((w, i) => <span key={i} className={`flex-1 ${i % 2 ? "max-sm:invisible" : ""}`}>{shortDate(w.from)}</span>)}
        </div>
      </motion.section>
    </div>
  );
}

function CardHeading({ title, href, link }: { title: string; href: string; link: string }) {
  return <div className="flex items-baseline justify-between gap-3"><h2 className="text-base font-semibold">{title}</h2><Link href={href} className="text-sm text-brand underline">{link}</Link></div>;
}

/** The logged-in person's open tasks, soonest first. Ticking one finishes it. */
function MyTasks({ tasks, projects, today }: Pick<Data, "tasks" | "projects"> & { today: string }) {
  const { patch } = useCrm();
  const [last, setLast] = useState<Task>(); // As it was before it was ticked, so it can be put back.
  const [problem, setProblem] = useState("");
  const open = tasks.filter((t) => t.status !== "done").sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const due = open.filter((t) => t.due && t.due <= today).length;
  const setStatus = (task: Task, status: TaskStatus, undo?: Task) => {
    setProblem("");
    patch("tasks", task.id, { status }).then(() => setLast(undo), (e: Error) => setProblem(`That didn’t work: ${e.message}`));
  };
  return (
    <motion.section {...rise(0.04)} aria-label="Your tasks" className="card p-6">
      <CardHeading title="Your tasks" href="/tasks" link="Task board" />
      <p className="text-sm text-muted">{due ? `${due} to finish today` : "Nothing due today"}</p>
      {open.length ? <ul className="-mx-3 mt-2">{open.slice(0, 5).map((t) => (
        <li key={t.id} className="flex items-center gap-3 rounded-lg px-3 transition-colors hover:bg-page">
          <button aria-label={`Finish ${t.title}`} title="Mark as done" onClick={() => setStatus(t, "done", t)} className="group grid size-8 shrink-0 place-items-center"><span className="grid size-5 place-items-center rounded-full border-2 border-muted text-transparent transition-colors group-hover:border-brand group-hover:text-brand"><Check size={12} strokeWidth={3.5} /></span></button>
          <Link href={`/tasks/${t.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2.5">
            <span className="min-w-0"><span className="block truncate font-medium">{t.title}</span><span className="block truncate text-sm text-muted">{projects.find((p) => p.id === t.project_id)?.name ?? "No project"}</span></span>
            <span className={`shrink-0 text-sm ${isLate(t.due, false, today) ? "font-semibold text-danger" : "text-muted"}`}>{t.due === today ? "Today" : t.due ? `Due ${shortDate(t.due)}` : "No due date"}</span></Link>
        </li>))}</ul> : <p className="mt-3">You have no open tasks.</p>}
      {open.length > 5 && <p className="mt-1 text-sm text-muted">And {open.length - 5} more</p>}
      <p role="status" className="mt-2 text-sm empty:hidden">{problem || (last && <>Finished “{last.title}”. <button onClick={() => setStatus(last, last.status)} className="text-brand underline">Undo</button></>)}</p>
    </motion.section>
  );
}
