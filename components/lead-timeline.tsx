"use client";

import { ArrowRight, CalendarDays, FileText, Globe, Mail, Phone, Plus, Reply, StickyNote } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { day, LOG_KINDS, type Activity, type Lead, type LogKind } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import { quoteNumber, quoteTotals } from "@/lib/quotes";
import { EVENT_KINDS } from "@/lib/records";
import { store } from "@/lib/store";
import { useCrm } from "./crm-provider";
import { StageTag } from "./ui";

const ICONS = { created: Plus, stage: ArrowRight, note: StickyNote, call: Phone, email: Mail, event: CalendarDays, quote: FileText, enquiry: Globe, answer: Reply };
type Entry = { id: string; at: string; icon: keyof typeof ICONS; title: React.ReactNode; body?: string; dateOnly?: boolean; by?: string | null };

function describe(a: Activity): Entry {
  const base = { id: a.id, at: a.created_at, icon: a.kind, body: a.body, by: a.member_id };
  if (a.kind === "created") return { ...base, title: "Lead added" };
  if (a.kind === "stage") return { ...base, title: <span className="flex flex-wrap items-center gap-x-2">Moved to {a.to_stage && <StageTag stage={a.to_stage} />}</span> };
  if (a.kind === "enquiry") return { ...base, title: "Enquiry from your website" };
  if (a.kind === "answer") return { ...base, title: "Customer answered" };
  return { ...base, title: LOG_KINDS[a.kind] };
}

export function LeadTimeline({ lead }: { lead: Lead }) {
  const { events = [], quotes = [], members = [] } = useCrm();
  const [activity, setActivity] = useState<Activity[]>();
  const [kind, setKind] = useState<LogKind>("note");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // A stage change adds an entry, so load again when the stage changes.
  useEffect(() => {
    let current = true;
    store().activity(lead.id).then(
      (loaded) => { if (current) setActivity(loaded); },
      (e: Error) => { if (current) setError(`Couldn’t load the timeline: ${e.message}`); },
    );
    return () => { current = false; };
  }, [lead.id, lead.stage]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError("");
    try {
      const added = await store().log(lead.id, kind, body.trim());
      setActivity((all = []) => [added, ...all]);
      setBody("");
    } catch (e) {
      setError(`Couldn’t save that: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  const today = day();
  const entries: Entry[] = [
    ...(activity ?? []).map(describe),
    ...events.filter((e) => e.lead_id === lead.id && e.date <= today).map((e): Entry => ({
      id: e.id, at: new Date(`${e.date}T${e.time ?? "00:00"}`).toISOString(), icon: "event", dateOnly: !e.time, body: e.notes,
      title: <>{EVENT_KINDS[e.kind]}: <Link href={`/calendar/${e.id}`} className="hover:underline">{e.title}</Link></>,
    })),
    ...quotes.filter((q) => q.lead_id === lead.id).map((q): Entry => ({
      id: q.id, at: q.created_at, icon: "quote",
      title: <><Link href={`/proposals/${q.id}`} className="hover:underline">Proposal {quoteNumber(q.number)}</Link> created, {moneyIn(q.currency).exact(quoteTotals(q).gross)}</>,
    })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  return (
    <section className="card mt-5 min-w-0 p-5 @5xl:mt-6 lg:p-6">
      <h3 className="text-lg font-semibold">Activity</h3>
      <form onSubmit={add} className="mt-3">
        <fieldset className="flex gap-1">
          <legend className="sr-only">Type of entry</legend>
          {Object.entries(LOG_KINDS).map(([id, label]) => (
            <label key={id} className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-page has-checked:bg-pick has-checked:text-brand has-focus-visible:outline-2">
              <input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id as LogKind)} className="sr-only" />{label}
            </label>
          ))}
        </fieldset>
        <textarea aria-label="Details" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={3}
          placeholder={kind === "note" ? "What should you remember?" : `What was the ${kind} about?`} className="field h-auto py-2" />
        <button disabled={busy || !body.trim() || !activity} className="btn mt-2">Add {kind}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      {activity && (
        <ol aria-label="Timeline" className="mt-6">
          {entries.map((e, i) => {
            const Icon = ICONS[e.icon];
            return (
              <motion.li key={e.id} layout="position" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="relative flex gap-3 pb-6">
                {i < entries.length - 1 && <span aria-hidden className="absolute bottom-0 left-4 top-8 w-px bg-line" />}
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-page text-muted"><Icon size={15} strokeWidth={1.75} aria-hidden /></span>
                <div className="min-w-0 pt-1">
                  <div className="font-medium">{e.title}</div>
                  {e.body && <p className="max-w-prose whitespace-pre-wrap break-words">{e.body}</p>}
                  <time dateTime={e.at} className="text-sm text-muted">{new Date(e.at).toLocaleString("en-GB", { dateStyle: "medium", ...(e.dateOnly ? {} : { timeStyle: "short" }) })}</time>
                  {e.by && members.some((m) => m.id === e.by) && <span className="text-sm text-muted">, {members.find((m) => m.id === e.by)!.name}</span>}
                </div>
              </motion.li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
