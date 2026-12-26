"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { day, isClosed, shortDate, SOURCES, type Activity } from "@/lib/leads";
import { buildReport } from "@/lib/reports";
import { store } from "@/lib/store";
import { useCrm, useMoney } from "./crm-provider";
import { cell } from "./list-page";
import { CountUp, LoadError, Skeleton, StageTag } from "./ui";

const PERIODS = { 30: "Last 30 days", 90: "Last 90 days", 365: "Last 12 months" };

export function ReportsView() {
  const { leads, members, error } = useCrm();
  const { whole: money } = useMoney();
  const [changes, setChanges] = useState<Activity[]>();
  const [problem, setProblem] = useState("");
  const [days, setDays] = useState(90);
  useEffect(() => { store().stageChanges().then(setChanges, (e: Error) => setProblem(e.message)); }, []);
  if (error) return <LoadError />;

  const report = leads && members && changes && buildReport(leads, changes, days, members.map((m) => m.id));
  const today = day();
  const overdue = (leads ?? []).filter((l) => !isClosed(l) && l.follow_up && l.follow_up < today).sort((a, b) => a.follow_up!.localeCompare(b.follow_up!));
  const best = Math.max(1, ...(report?.months.map((m) => m.value) ?? []));

  function exportCsv() {
    if (!report) return;
    const rows = [["Source", "New leads", "Won", "Lost", "Won value"], ...report.sources.map((s) => [SOURCES[s.id], s.added, s.won, s.lost, s.value])];
    const url = URL.createObjectURL(new Blob(["\ufeff", rows.map((r) => r.join(",")).join("\r\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `report-${days}-days.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-semibold">Reports</h1>
          <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="field mt-0 w-44">{Object.entries(PERIODS).map(([d, label]) => <option key={d} value={d}>{label}</option>)}</select>
          <button onClick={exportCsv} disabled={!report} className="btn"><Download size={16} />Export</button>
        </div>
        {problem ? <p role="alert" className="text-danger">Couldn’t load the report: {problem}</p> : !report ? <Skeleton className="h-96" /> : (
          <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
            <dl className="card grid grid-cols-2 gap-y-5 py-5 lg:col-span-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
              {[["New leads", <CountUp key="a" value={report.added} />], ["Won value", <CountUp key="b" value={report.value} format={money} />],
                ["Win rate", report.winRate === null ? "None closed" : `${Math.round(report.winRate * 100)}%`], ["Average time to win", report.daysToWin === null ? "None won" : `${Math.round(report.daysToWin)} days`]].map(([label, value]) => (
                <div key={String(label)} className="px-6"><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd></div>))}
            </dl>
            <section className="card p-6">
              <h2 className="font-semibold">Won value by month</h2>
              <ul className="mt-6 flex h-52 border-b border-line">{report.months.map((m, i) => (
                <li key={+m.from} title={`${m.count} ${m.count === 1 ? "deal" : "deals"} won`} className="flex flex-1 flex-col items-center justify-end">
                  <span className="mb-1 text-xs tabular-nums sm:text-sm">{money(m.value)}</span>
                  <div className="grow-y w-6 rounded-t bg-brand transition-[height] duration-500" style={{ height: `${(m.value / best) * 82}%`, animationDelay: `${i * 0.05}s` }} />
                </li>))}</ul>
              <div className="mt-2 flex text-center text-sm text-muted">{report.months.map((m) => <span key={+m.from} className="flex-1">{m.from.toLocaleDateString("en-GB", { month: "short" })}</span>)}</div>
            </section>
            <section className="card p-6">
              <h2 className="font-semibold">Overdue follow-ups</h2>
              {overdue.length ? <ul className="-mx-3 mt-2">{overdue.slice(0, 6).map((l) => (
                <li key={l.id}><Link href={`/leads?id=${l.id}`} className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-page"><span>{l.name}<span className="block"><StageTag stage={l.stage} /></span></span><span className="text-sm font-semibold text-danger">Due {shortDate(l.follow_up!)}</span></Link></li>))}</ul>
                : <p className="mt-2 text-muted">You’re up to date.</p>}
              {overdue.length > 6 && <p className="text-sm text-muted">And {overdue.length - 6} more</p>}
              <Link href="/settings" className="mt-3 inline-block text-sm text-brand underline">Set up email reminders</Link>
            </section>
            <section className="card overflow-hidden lg:col-span-2">
              <h2 className="p-5 pb-2 font-semibold">Where your sales come from</h2>
              <table className="w-full"><thead className="border-b border-line text-sm text-muted"><tr>
                <th className={`${cell} font-medium`}>Source</th><th className={`${cell} !text-right font-medium`}>New leads</th><th className={`${cell} !text-right font-medium`}>Won</th><th className={`${cell} !text-right font-medium max-sm:hidden`}>Lost</th><th className={`${cell} !text-right font-medium`}>Won value</th></tr></thead>
                <tbody className="divide-y divide-line tabular-nums">{report.sources.map((s) => (
                  <tr key={s.id}><td className={cell}>{SOURCES[s.id]}</td><td className={`${cell} !text-right`}>{s.added}</td><td className={`${cell} !text-right`}>{s.won}</td><td className={`${cell} !text-right max-sm:hidden`}>{s.lost}</td><td className={`${cell} !text-right`}>{money(s.value)}</td></tr>))}</tbody></table>
            </section>
            <section className="card overflow-hidden lg:col-span-2">
              <h2 className="p-5 pb-2 font-semibold">Results by person</h2>
              <table className="w-full"><thead className="border-b border-line text-sm text-muted"><tr>
                <th className={`${cell} font-medium`}>Owner</th><th className={`${cell} !text-right font-medium`}>Open now</th><th className={`${cell} !text-right font-medium`}>Won</th><th className={`${cell} !text-right font-medium max-sm:hidden`}>Lost</th><th className={`${cell} !text-right font-medium`}>Won value</th></tr></thead>
                <tbody className="divide-y divide-line tabular-nums">{report.people.map((p) => (
                  <tr key={p.id ?? "none"}><td className={cell}>{members?.find((m) => m.id === p.id)?.name ?? "Unassigned"}</td><td className={`${cell} !text-right`}>{p.open}</td><td className={`${cell} !text-right`}>{p.won}</td><td className={`${cell} !text-right max-sm:hidden`}>{p.lost}</td><td className={`${cell} !text-right`}>{money(p.value)}</td></tr>))}</tbody></table>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
