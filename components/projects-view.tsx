"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PROJECTS, shortDate } from "@/lib/leads";
import { isLate, progress, PROJECT_STATUSES, type ProjectStatus } from "@/lib/work";
import { useCrm, useMoney } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";
import { Owner, ProgressBar, Tag } from "./ui";

const ORDER = Object.keys(PROJECT_STATUSES) as ProjectStatus[];
const rank = (s: ProjectStatus) => ["active", "planning", "paused", "done"].indexOf(s);

export function ProjectsView() {
  const { projects, tasks } = useCrm();
  const { whole: money } = useMoney();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (projects ?? []).filter((p) => (!status || p.status === status) && (!q || [p.name, p.company, PROJECTS[p.type]].some((t) => t.toLowerCase().includes(q))))
    .sort((a, b) => rank(a.status) - rank(b.status) || (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  const open = (projects ?? []).filter((p) => p.status !== "done");
  const late = open.filter((p) => isLate(p.due_date, false)).length;
  return (
    <ListPage title="Projects" addLabel="Add project" addHref="/projects/new" query={query} onQuery={setQuery} loading={!projects || !tasks}
      summary={`${open.length} open, worth ${money(open.reduce((sum, p) => sum + Number(p.budget), 0))}${late ? `. ${late} past the deadline` : ""}`}
      filters={<select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="field mt-0 w-36"><option value="">All projects</option>{ORDER.map((s) => <option key={s} value={s}>{PROJECT_STATUSES[s].label}</option>)}</select>}
      empty={shown.length ? undefined : projects?.length ? "No projects match." : "No projects yet. Add one here, or from a deal you have won."}>
      <table className="w-full table-fixed">
        <thead className="border-b border-line text-sm text-muted"><tr>
          <th className={`${cell} font-medium`}>Project</th><th className={`${cell} w-32 font-medium max-md:hidden`}>Status</th><th className={`${cell} w-36 font-medium lg:w-52`}>Progress</th>
          <th className={`${cell} w-28 font-medium max-lg:hidden`}>Owner</th><th className={`${cell} w-28 font-medium max-md:hidden`}>Deadline</th><th className={`${cell} w-32 !text-right font-medium max-lg:hidden`}>Budget</th>
        </tr></thead>
        <tbody className="divide-y divide-line">{shown.map((p, i) => (
          <motion.tr key={p.id} {...rowMotion(i)} onClick={() => router.push(`/projects/${p.id}`)} className="cursor-pointer transition-colors hover:bg-page">
            <td className={cell}><Link href={`/projects/${p.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium hover:underline">{p.name}</Link><span className="block truncate text-sm text-muted">{[p.company, PROJECTS[p.type]].filter(Boolean).join(", ")}</span></td>
            <td className={`${cell} max-md:hidden`}><Tag {...PROJECT_STATUSES[p.status]} /></td>
            <td className={cell}><ProgressBar value={progress(p, tasks ?? [])} label={`Progress of ${p.name}`} /></td>
            <td className={`${cell} max-lg:hidden`}><Owner id={p.owner_id} /></td>
            <td className={`${cell} max-md:hidden ${isLate(p.due_date, p.status === "done") ? "font-medium text-danger" : ""}`}>{p.due_date ? shortDate(p.due_date) : <span className="text-muted">None</span>}</td>
            <td className={`${cell} !text-right tabular-nums max-lg:hidden`}>{money(p.budget)}</td>
          </motion.tr>))}</tbody>
      </table>
    </ListPage>
  );
}
