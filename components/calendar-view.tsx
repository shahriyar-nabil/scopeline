"use client";

import { ChevronLeft, ChevronRight, Flag, Phone, Plus, Presentation, Rocket, Users } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { day, isClosed } from "@/lib/leads";
import { EVENT_KINDS, type EventKind } from "@/lib/records";
import { useCrm } from "./crm-provider";
import { LoadError } from "./ui";

const KIND_STYLE = {
  call: { Icon: Phone, color: "var(--s-contacted)" },
  meeting: { Icon: Users, color: "var(--s-proposal)" },
  workshop: { Icon: Presentation, color: "var(--s-discovery)" },
  launch: { Icon: Rocket, color: "var(--s-won)" },
  follow_up: { Icon: Flag, color: "var(--s-new)" },
};

type Item = { id: string; title: string; date: string; time: string | null; kind: EventKind | "follow_up"; leadId: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (date: string) => new Date(`${date}T00:00`);

/** Whole weeks, Monday first, covering the month that contains the date. */
function monthDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i));
}

export function CalendarView() {
  const { events, leads, error } = useCrm();
  const param = useSearchParams().get("date");
  const picked = param && /^\d{4}-\d{2}-\d{2}$/.test(param) && !isNaN(+local(param)) ? param : undefined;
  const setPicked = (date: string) => window.history.replaceState(null, "", `/calendar?date=${date}`);
  if (error) return <LoadError />;
  // The page is built ahead of time, so wait for data before working out what "today" is.
  if (!events || !leads) return <main className="flex-1 p-8 text-muted">Loading calendar…</main>;

  const today = day();
  const selected = picked ?? today;
  const month = local(selected);
  const items: Item[] = [
    ...events.map((e) => ({ id: e.id, title: e.title, date: e.date, time: e.time?.slice(0, 5) ?? null, kind: e.kind, leadId: e.lead_id })),
    ...leads.filter((l) => l.follow_up && !isClosed(l)).map((l) => ({ id: `follow-${l.id}`, title: `Follow up with ${l.name}`, date: l.follow_up!, time: null, kind: "follow_up" as const, leadId: l.id })),
  ].sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title));
  const on = (date: string) => items.filter((i) => i.date === date);

  function changeMonth(by: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + by, 1);
    const now = local(today);
    setPicked(next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth() ? today : iso(next));
  }

  return (
    <main className="grid min-h-0 flex-1 content-start lg:grid-cols-[1fr_21rem] lg:content-stretch">
      <section aria-label="Month" className="flex min-h-0 flex-col p-4 lg:overflow-y-auto lg:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-2xl font-semibold max-sm:w-full">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h1>
          <button onClick={() => setPicked(today)} className="btn">Today</button>
          <button onClick={() => changeMonth(-1)} aria-label="Previous month" className="btn w-10 px-0"><ChevronLeft size={18} /></button>
          <button onClick={() => changeMonth(1)} aria-label="Next month" className="btn w-10 px-0"><ChevronRight size={18} /></button>
          <Link href={`/calendar/new?date=${selected}`} className="btn btn-main max-sm:ml-auto"><Plus size={16} />Add event</Link>
        </div>
        <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-line bg-line">
          <div aria-hidden className="grid grid-cols-7 bg-panel py-2 text-center text-sm text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>
          <motion.div key={iso(month).slice(0, 7)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
            className="mt-px grid flex-1 auto-rows-fr grid-cols-7 gap-px">
            {monthDays(month).map((d) => {
              const date = iso(d);
              const list = on(date);
              return (
                <button key={date} onClick={() => setPicked(date)} aria-pressed={date === selected}
                  aria-label={`${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${list.length} ${list.length === 1 ? "item" : "items"}`}
                  className={`flex min-h-14 min-w-0 flex-col gap-1 p-1.5 text-left transition-colors focus-visible:-outline-offset-2 sm:min-h-24 ${date === selected ? "bg-pick" : "bg-panel hover:bg-page"}`}>
                  <span className={`grid size-6 place-items-center rounded-full text-sm tabular-nums ${date === today ? "bg-brand font-semibold text-on-brand" : d.getMonth() === month.getMonth() ? "" : "text-muted opacity-60"}`}>{d.getDate()}</span>
                  <span className="flex gap-1 px-1 sm:hidden">{list.slice(0, 3).map((i) => <span key={i.id} className="size-1.5 rounded-full" style={{ background: KIND_STYLE[i.kind].color }} />)}</span>
                  {list.slice(0, list.length > 3 ? 2 : 3).map((i) => (
                    <span key={i.id} className="flex w-full items-center gap-1.5 text-xs max-sm:hidden">
                      <span className="h-3.5 w-0.75 shrink-0 rounded-full" style={{ background: KIND_STYLE[i.kind].color }} />
                      <span className="truncate">{i.time && <span className="text-muted">{i.time} </span>}{i.title}</span>
                    </span>
                  ))}
                  {list.length > 3 && <span className="px-2 text-xs text-muted max-sm:hidden">{list.length - 2} more</span>}
                </button>
              );
            })}
          </motion.div>
        </div>
      </section>

      <section aria-label="Day" className="border-line bg-panel p-4 max-lg:border-t lg:overflow-y-auto lg:border-l lg:p-6">
        <h2 className="text-lg font-semibold">{selected === today ? "Today" : local(selected).toLocaleDateString("en-GB", { weekday: "long" })}</h2>
        <p className="text-muted">{local(selected).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
        {!on(selected).length && <p className="mt-5 text-muted">Nothing planned.</p>}
        <ul key={selected} className="mt-4 grid gap-1">
          {on(selected).map((i, n) => {
            const { Icon, color } = KIND_STYLE[i.kind];
            const body = <>
              <Icon size={18} strokeWidth={1.75} style={{ color }} className="mt-0.5 shrink-0" />
              <span className="min-w-0"><span className="block font-medium">{i.title}</span>
                <span className="text-sm text-muted">{i.kind === "follow_up" ? "From the lead’s follow-up date" : `${EVENT_KINDS[i.kind]}${i.time ? `, ${i.time}` : ", all day"}`}</span></span>
            </>;
            const style = "-mx-2 flex w-[calc(100%+1rem)] gap-3 rounded-md p-2 text-left transition-colors hover:bg-page";
            return (
              <motion.li key={i.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.04 }}>
                <Link href={i.kind === "follow_up" ? `/leads?id=${i.leadId}` : `/calendar/${i.id}`} className={style}>{body}</Link>
              </motion.li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
