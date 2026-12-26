"use client";

import { ArrowLeft, Download, FileText, FolderKanban, Plus, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { day, groupByFollowUp, isClosed, PROJECTS, scoreLead, shortDate, STAGES, toCsv, total, type Lead, type LeadInput, type Stage } from "@/lib/leads";
import { LeadForm } from "./lead-form";
import { LeadTimeline } from "./lead-timeline";
import { useCrm, useMoney } from "./crm-provider";
import { Avatar, CountUp, LoadError, Owner, OwnerFilter, ownedBy, Score, Skeleton, StageTag } from "./ui";

// With no lead open the list fills the page, and each row spreads into these columns.
const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem_7rem] lg:gap-4 lg:px-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_6.5rem_9rem_7rem]";

export function LeadsView() {
  const { leads, projects, error, save, remove, isAdmin } = useCrm();
  const { whole: money } = useMoney();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<Stage | "">("");
  const [owner, setOwner] = useState("");
  const selected = useSearchParams().get("id") ?? undefined;
  // Keeping the open lead in the address makes Back, refresh and links work.
  const setSelected = (id?: string) => window.history.pushState(null, "", id ? `/leads?id=${id}` : "/leads");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (leads ?? []).filter((l) =>
      (!stage || l.stage === stage) && ownedBy(l.owner_id, owner) &&
      (!q || [l.name, l.company, l.email, l.phone, l.city, PROJECTS[l.project]].some((text) => text.toLowerCase().includes(q))));
  }, [leads, query, stage, owner]);

  const lead = leads?.find((l) => l.id === selected);
  const project = projects?.find((p) => p.lead_id === selected);
  const open = (leads ?? []).filter((l) => !isClosed(l));

  async function saveLead(input: LeadInput) {
    await save("leads", lead?.id, input);
  }
  async function removeLead() {
    if (!lead) return;
    await remove("leads", lead.id);
    setSelected(undefined);
  }
  function exportCsv() {
    const url = URL.createObjectURL(new Blob(["\ufeff", toCsv(shown)], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "leads.csv" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className={`grid min-h-0 flex-1 ${selected ? "lg:grid-cols-[21rem_1fr] xl:grid-cols-[26rem_1fr]" : ""}`}>
      <section aria-label="Lead list" className={`flex min-h-0 min-w-0 flex-col ${selected ? "border-r border-line bg-panel max-lg:hidden" : "bg-panel lg:bg-page"}`}>
        <div className={`grid gap-3 border-b border-line p-4 ${selected ? "" : "lg:border-0 lg:p-8 lg:pb-5"}`}>
          <div className="flex items-center gap-2">
            <div className="mr-auto min-w-0"><h1 className="text-2xl font-semibold">Leads</h1>
              <p className="text-muted">{leads ? <>{open.length} open, worth <CountUp value={total(open)} format={money} /></> : "Loading leads…"}</p></div>
            <button onClick={exportCsv} disabled={!shown.length} className="btn shrink-0 px-3"><Download size={16} /><span className={selected ? "sr-only" : "max-sm:sr-only"}>Export</span></button>
            <Link href="/leads/new" className="btn btn-main shrink-0 whitespace-nowrap px-3"><Plus size={16} />Add lead</Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className={`relative w-full ${selected ? "" : "sm:max-w-sm"}`}>
              <span className="sr-only">Search leads</span>
              <Search size={16} className="absolute left-3 top-3 text-muted" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="field mt-0 pl-9" />
            </label>
            <select aria-label="Filter by stage" value={stage} onChange={(e) => setStage(e.target.value as Stage | "")} className={`field mt-0 min-w-0 flex-1 ${selected ? "" : "sm:max-w-40"}`}>
              <option value="">All stages</option>
              {Object.entries(STAGES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <OwnerFilter value={owner} onChange={setOwner} className={`min-w-0 flex-1 ${selected ? "" : "sm:max-w-40"}`} />
          </div>
        </div>
        <motion.div layoutScroll className={`relative flex-1 overflow-y-auto pb-6 ${selected ? "" : "lg:px-8 lg:pb-8"}`}>
          <div className={selected ? "" : "lg:rounded-xl lg:border lg:border-line lg:bg-panel lg:pb-2 lg:shadow-[0_1px_2px_rgb(16_28_56/0.05)]"}>
          {!selected && shown.length > 0 && <div aria-hidden className={`hidden border-b border-line py-3 text-sm text-muted ${COLUMNS}`}>
            <span>Lead</span><span>Email and phone</span><span className="max-xl:hidden">Project</span><span className="max-xl:hidden">Owner</span><span>Follow-up and stage</span><span className="text-right">Value</span></div>}
          {error ? <LoadError />
            : !leads ? <div className="grid gap-3 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            : !shown.length ? <p className="p-4 text-muted">{leads.length ? "No leads match. Try a different search or stage." : "No leads yet. Add your first one to start."}</p>
            : groupByFollowUp(shown).map((group, g) => (
              <section key={group.title}>
                <motion.h2 layout="position" className={`px-4 pb-1 ${selected ? "" : "lg:px-5"} pt-5 text-sm font-semibold ${group.title === "Overdue" ? "text-danger" : "text-muted"}`}>{group.title} ({group.leads.length})</motion.h2>
                <ul>
                  <AnimatePresence mode="popLayout">
                    {group.leads.map((l, i) => <Row key={l.id} lead={l} delay={Math.min((g * 2 + i) * 0.035, 0.35)} current={l.id === selected} wide={!selected} onSelect={() => setSelected(l.id)} />)}
                  </AnimatePresence>
                </ul>
              </section>))}
          </div>
        </motion.div>
      </section>

      {selected && <section aria-label="Lead details" className="@container relative min-h-0 overflow-x-hidden overflow-y-auto p-4 lg:p-8">
        {leads && (
          <motion.div key={selected} initial={{ opacity: 0, x: 36 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
            <div className="mb-4 flex justify-between gap-2 lg:mb-5"><button onClick={() => setSelected(undefined)} className="btn"><ArrowLeft size={16} />All leads</button>
              {lead?.stage === "won" && (project ? <Link href={`/projects/${project.id}`} className="btn ml-auto"><FolderKanban size={16} />Open project</Link> : <Link href={`/projects/new?lead=${lead.id}`} className="btn btn-main ml-auto"><FolderKanban size={16} />Create project</Link>)}
              {lead && lead.stage !== "won" && <Link href={`/proposals/new?lead=${lead.id}`} className="btn"><FileText size={16} />Create proposal</Link>}</div>
            {lead ? <LeadHeading lead={lead} /> : <h2 className="text-2xl font-semibold">This lead no longer exists</h2>}
            {lead && <div className="grid items-start gap-x-5 @5xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-w-0"><LeadForm lead={lead} onSave={saveLead} onDelete={isAdmin ? removeLead : undefined} /></div>
              <LeadTimeline lead={lead} />
            </div>}
          </motion.div>
        )}
      </section>}
    </main>
  );
}

function Row({ lead, delay, current, wide, onSelect, ref }: { lead: Lead; delay: number; current: boolean; wide: boolean; onSelect: () => void; ref?: React.Ref<HTMLLIElement> }) {
  const { whole: money } = useMoney();
  const overdue = !isClosed(lead) && !!lead.follow_up && lead.follow_up < day();
  return (
    <motion.li ref={ref} layout="position" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.3, opacity: { delay, duration: 0.25 }, y: { delay, duration: 0.3 } }}>
      <button onClick={onSelect} aria-current={current || undefined} className={`relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-page ${wide ? COLUMNS : ""}`}>
        {current && <motion.span layoutId="lead-mark" className="absolute inset-0 bg-pick" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}
        <span className="relative flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={lead.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{lead.name}</span>
            <span className="block truncate text-sm text-muted">{lead.company || lead.city || PROJECTS[lead.project]}</span>
          </span>
        </span>
        {wide && <>
          <span className="hidden min-w-0 lg:block"><span className="block truncate">{lead.email}</span><span className="block truncate text-sm text-muted">{lead.phone}</span></span>
          <span className="hidden truncate xl:block">{PROJECTS[lead.project]}</span>
          <span className="hidden truncate xl:block"><Owner id={lead.owner_id} /></span>
          <span className="hidden lg:block"><span className={`block ${overdue ? "text-danger" : ""}`}>{isClosed(lead) ? "Closed" : lead.follow_up ? shortDate(lead.follow_up) : "Not set"}</span><StageTag stage={lead.stage} /></span>
        </>}
        <span className="relative text-right">
          <span className="block tabular-nums">{money(lead.value)}</span>
          <span className={wide ? "lg:hidden" : ""}><StageTag stage={lead.stage} /></span>
        </span>
      </button>
    </motion.li>
  );
}

function LeadHeading({ lead }: { lead: Lead }) {
  const { reasons } = scoreLead(lead);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={lead.name} large />
      <div className="min-w-60 flex-1">
        <h2 className="break-words text-2xl font-semibold">{lead.name}</h2>
        <p className="flex flex-wrap gap-x-4"><StageTag stage={lead.stage} />
          {lead.follow_up && !isClosed(lead) && <span className="text-sm text-muted">Follow up {shortDate(lead.follow_up)}</span>}
          <span className="text-sm text-muted">{PROJECTS[lead.project]}</span><Owner id={lead.owner_id} /></p>
      </div>
      {!isClosed(lead) && (
        <div className="flex items-center gap-3">
          <Score lead={lead} />
          <p className="max-w-44 text-sm text-muted">Priority: 30 base, {reasons.map((r) => `${r.label} ${r.points > 0 ? "+" : "−"}${Math.abs(r.points)}`).join(", ")}</p>
        </div>
      )}
    </div>
  );
}
