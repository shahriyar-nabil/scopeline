"use client";

import { Bell, CheckCheck, FileText, Globe, LifeBuoy, ListChecks, ReceiptText, UserRoundSearch } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { day } from "@/lib/leads";
import { isUnread, noticesFor, type Notice } from "@/lib/notices";
import { TABLES, type Data } from "@/lib/records";
import { store } from "@/lib/store";
import { useCrm } from "./crm-provider";
import { rowMotion } from "./list-page";
import { LoadError, Skeleton } from "./ui";

const ICONS = { task: ListChecks, lead: UserRoundSearch, enquiry: Globe, proposal: FileText, invoice: ReceiptText, ticket: LifeBuoy };

/** The logged-in person's notifications, or undefined while loading. */
export function useNotices() {
  const crm = useCrm();
  return crm.me && TABLES.every((t) => crm[t]) ? noticesFor(crm.me, crm as unknown as Data) : undefined;
}

export function BellLink() {
  const { me } = useCrm();
  const unread = useNotices()?.filter((n) => isUnread(n, me!)).length ?? 0;
  return (
    <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} className="relative grid size-10 shrink-0 place-items-center rounded-md text-muted transition hover:bg-page hover:text-ink">
      <Bell size={19} strokeWidth={1.75} />
      {unread > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-none text-panel tabular-nums">{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}

export function NoticesView() {
  const { me, error, reloadTeam } = useCrm();
  const notices = useNotices();
  const [onlyNew, setOnlyNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  if (error) return <LoadError />;
  const unread = notices?.filter((n) => isUnread(n, me!)) ?? [];
  const shown = onlyNew ? unread : notices ?? [];
  const today = day();
  const groups = ["Today", "Earlier"].map((title, i) => ({ title, list: shown.filter((n) => (dateOf(n) === today) === (i === 0)) })).filter((g) => g.list.length);
  async function readAll() {
    setBusy(true);
    setProblem("");
    try {
      await store().updateMember(me!.id, { seen_at: new Date().toISOString() });
      await reloadTeam();
    } catch (e) {
      setProblem(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto"><h1 className="text-2xl font-semibold">Notifications</h1><p className="text-muted">{notices ? `${unread.length} new. Each one goes away when the work is done.` : "Loading…"}</p></div>
          <select aria-label="Show" value={onlyNew ? "new" : ""} onChange={(e) => setOnlyNew(!!e.target.value)} className="field mt-0 w-32"><option value="">All</option><option value="new">Only new</option></select>
          <button onClick={readAll} disabled={busy || !unread.length} className="btn"><CheckCheck size={16} />Mark all as read</button>
        </div>
        {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}
        {!notices ? <Skeleton className="mt-5 h-96" /> : !groups.length ? <p className="card mt-5 p-6">{onlyNew ? "Nothing new." : "You’re up to date. Nothing needs your attention."}</p>
          : groups.map((g) => (
            <section key={g.title} className="mt-5"><h2 className="mb-2 font-semibold">{g.title}</h2>
              <ul className="card divide-y divide-line overflow-hidden">{g.list.map((n, i) => { const Icon = ICONS[n.kind], fresh = isUnread(n, me!); return (
                <motion.li key={n.id} {...rowMotion(i)}><Link href={n.href} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-page focus-visible:-outline-offset-2 lg:px-6">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full ${fresh ? "bg-pick text-brand" : "bg-page text-muted"}`}><Icon size={17} strokeWidth={1.75} aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className={`block ${fresh ? "font-semibold" : ""}`}>{n.title}{fresh && <span className="sr-only"> (new)</span>}</span><span className="block truncate text-sm text-muted">{n.detail}</span></span>
                  <time dateTime={n.at} className="shrink-0 text-sm text-muted">{dateOf(n) === today ? timeOf(n) : new Date(n.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</time>
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${fresh ? "bg-brand" : ""}`} />
                </Link></motion.li>); })}</ul>
            </section>))}
      </div>
    </main>
  );
}
const dateOf = (n: Notice) => { const d = new Date(n.at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Due dates have no time of day, so they show none. */
const timeOf = (n: Notice) => (n.kind === "task" || n.kind === "lead" || n.kind === "invoice" ? "Today" : new Date(n.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
