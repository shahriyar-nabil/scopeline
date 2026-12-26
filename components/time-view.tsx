"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { day, shortDate } from "@/lib/leads";
import { minutesOf, readTime, showTime, weekStart, type TimeEntry } from "@/lib/service";
import { addDays } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { rowMotion } from "./list-page";
import { LoadError, OwnerFilter, ownedBy, Skeleton } from "./ui";

export const TIME_HELP = "Write the time like 1.5, 1:30 or 45m.";
const weekday = (date: string, weekday: "short" | "long") => new Date(`${date}T00:00`).toLocaleDateString("en-GB", { weekday });

export const TimeView = () => <Suspense><Time /></Suspense>;

function Time() {
  const { times, projects, members, me, error } = useCrm();
  const router = useRouter();
  const project = useSearchParams().get("project") ?? "";
  const [person, setPerson] = useState("");
  const [week, setWeek] = useState(() => weekStart(day()));
  if (error) return <LoadError />;

  const today = day(), end = addDays(week, 6);
  const picked = (times ?? []).filter((t) => (!project || t.project_id === project) && ownedBy(t.member_id, person));
  const shown = picked.filter((t) => t.date >= week && t.date <= end);
  const days = Array.from({ length: 7 }, (_, i) => { const date = addDays(week, i); return { date, entries: shown.filter((t) => t.date === date) }; });
  const most = Math.max(1, ...days.map((d) => minutesOf(d.entries)));
  const projectName = (id: string | null) => projects?.find((p) => p.id === id)?.name ?? "No project";
  const memberName = (id: string | null) => members?.find((m) => m.id === id)?.name ?? "Someone who left";
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto"><h1 className="text-2xl font-semibold">Time</h1><p className="text-muted">Log what you worked on, and see where the hours go.</p></div>
          <select aria-label="Filter by project" value={project} onChange={(e) => router.replace(e.target.value ? `/time?project=${e.target.value}` : "/time")} className="field mt-0 w-52 max-sm:w-full"><option value="">All projects</option>{projects?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <OwnerFilter value={person} onChange={setPerson} mine="My time" none={false} label="Filter by person" className="w-40 max-sm:w-full" />
        </div>
        {!times || !projects || !members || !me ? <Skeleton className="mt-5 h-96" /> : <>
          <AddTime key={project} project={project} onAdded={(date) => setWeek(weekStart(date))} />

          <section aria-label="Hours by day" className="card mt-5">
            <div className="flex flex-wrap items-center gap-2 p-4 lg:px-6">
              <button onClick={() => setWeek(addDays(week, -7))} aria-label="Week before" className="btn px-2.5"><ChevronLeft size={18} /></button>
              <button onClick={() => setWeek(addDays(week, 7))} aria-label="Week after" className="btn px-2.5"><ChevronRight size={18} /></button>
              <h2 className="ml-1 font-semibold">{shortDate(week)} to {shortDate(end)}</h2>
              {week !== weekStart(today) && <button onClick={() => setWeek(weekStart(today))} className="text-sm text-brand underline">This week</button>}
              <p className="ml-auto text-lg font-semibold tabular-nums">{showTime(minutesOf(shown))}</p>
            </div>
            <ul className="grid grid-cols-7 border-t border-line px-2 pb-4 pt-5 lg:px-4">{days.map((d, i) => (
              <li key={d.date} className="flex flex-col items-center text-center">
                <span className="text-xs tabular-nums sm:text-sm">{minutesOf(d.entries) ? showTime(minutesOf(d.entries)) : <span className="text-muted">0h</span>}</span>
                <span aria-hidden className="mt-1 flex h-24 w-full items-end justify-center border-b border-line"><span key={week} className="grow-y w-5 rounded-t bg-brand sm:w-8" style={{ height: `${(minutesOf(d.entries) / most) * 100}%`, animationDelay: `${i * 0.03}s` }} /></span>
                <span className={`mt-2 text-sm ${d.date === today ? "font-semibold text-brand" : "text-muted"}`}>{weekday(d.date, "short")}</span>
              </li>))}</ul>
          </section>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <section className="card min-w-0 overflow-hidden" aria-label="Entries">
              {!shown.length && <p className="p-5 text-muted lg:px-6">No time logged in this week.</p>}
              {days.filter((d) => d.entries.length).reverse().map((d) => (
                <div key={d.date} className="border-b border-line last:border-0">
                  <h2 className="flex justify-between bg-page px-5 py-2 text-sm font-medium lg:px-6"><span>{weekday(d.date, "long")} {shortDate(d.date)}</span><span className="tabular-nums">{showTime(minutesOf(d.entries))}</span></h2>
                  <ul className="divide-y divide-line">{d.entries.map((t, i) => <Entry key={t.id} index={i} entry={t} project={projectName(t.project_id)} person={memberName(t.member_id)} />)}</ul>
                </div>))}
            </section>
            <div className="grid min-w-0 gap-5">
              <Split title="By project" entries={shown} by={(t) => projectName(t.project_id)} />
              <Split title="By person" entries={shown} by={(t) => memberName(t.member_id)} />
              {project && <section className="card p-5"><h2 className="font-semibold">All weeks</h2><p className="mt-1"><span className="text-2xl font-semibold tabular-nums">{showTime(minutesOf(picked))}</span> <span className="text-muted">on {projectName(project)}</span></p><Link href={`/projects/${project}`} className="mt-2 inline-block text-sm text-brand underline">Open project</Link></section>}
            </div>
          </div>
        </>}
      </div>
    </main>
  );
}

function Entry({ entry, project, person, index }: { entry: TimeEntry; project: string; person: string; index: number }) {
  const { me, isAdmin } = useCrm();
  const content = <><span className="min-w-0 flex-1"><span className="block truncate font-medium">{entry.note || project}</span><span className="block truncate text-sm text-muted">{entry.note ? `${project}, ${person}` : person}</span></span><span className="shrink-0 tabular-nums">{showTime(entry.minutes)}</span></>;
  const row = "flex items-center gap-4 px-5 py-3 lg:px-6";
  return <motion.li {...rowMotion(index)}>{isAdmin || entry.member_id === me?.id ? <Link href={`/time/${entry.id}`} className={`${row} transition-colors hover:bg-page focus-visible:-outline-offset-2`}>{content}</Link> : <div className={row}>{content}</div>}</motion.li>;
}

/** Hours added up by project or person, most first. */
function Split({ title, entries, by }: { title: string; entries: TimeEntry[]; by: (t: TimeEntry) => string }) {
  const sums = new Map<string, number>();
  for (const t of entries) sums.set(by(t), (sums.get(by(t)) ?? 0) + t.minutes);
  const rows = [...sums].sort((a, b) => b[1] - a[1]), all = minutesOf(entries);
  return (
    <section className="card p-5">
      <h2 className="font-semibold">{title}</h2>
      {rows.length ? <ul className="mt-3 grid gap-3">{rows.map(([name, minutes]) => (
        <li key={name}><span className="flex justify-between gap-3"><span className="truncate">{name}</span><span className="shrink-0 tabular-nums">{showTime(minutes)}</span></span>
          <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-line"><span className="grow-x block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(minutes / all) * 100}%` }} /></span></li>))}</ul>
        : <p className="mt-1 text-muted">Nothing yet.</p>}
    </section>
  );
}

function AddTime({ project, onAdded }: { project: string; onAdded: (date: string) => void }) {
  const { projects = [], save } = useCrm();
  const [on, setOn] = useState(project);
  const [date, setDate] = useState(day());
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const minutes = readTime(time);
    if (!minutes) return setStatus(TIME_HELP);
    setBusy(true);
    try {
      await save("times", undefined, { project_id: on || null, date, minutes, note: note.trim() });
      setTime("");
      setNote("");
      setStatus(`Added ${showTime(minutes)}.`);
      onAdded(date);
    } catch (e) {
      setStatus(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} onChange={() => setStatus("")} aria-label="Log time" className="card mt-5 grid items-end gap-4 p-5 text-sm font-medium sm:grid-cols-2 lg:grid-cols-[1.6fr_1.2fr_10rem_7rem_auto] lg:px-6">
      <label>What did you work on?<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="field" /></label>
      <label>Project<select value={on} onChange={(e) => setOn(e.target.value)} className="field"><option value="">No project</option>{projects.filter((p) => p.status !== "done" || p.id === on).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Date<input type="date" value={date} max={day()} onChange={(e) => setDate(e.target.value)} required className="field" /></label>
      <label>Time<input value={time} onChange={(e) => setTime(e.target.value)} placeholder="1:30" required className="field" /></label>
      <button disabled={busy} className="btn btn-main"><Plus size={16} />Add time</button>
      <p role="status" className="font-normal empty:hidden sm:col-span-full">{status}</p>
    </form>
  );
}
