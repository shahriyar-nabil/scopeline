"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { shortDate } from "@/lib/leads";
import { TICKET_STATUSES, ticketNumber, type TicketStatus } from "@/lib/service";
import { useCrm } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";
import { Owner, OwnerFilter, ownedBy, Tag } from "./ui";

const ORDER = Object.keys(TICKET_STATUSES) as TicketStatus[];

export function TicketsView() {
  const { tickets, replies, projects } = useCrm();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [person, setPerson] = useState("");
  const q = query.trim().toLowerCase();
  const all = (tickets ?? []).filter((t) => ownedBy(t.assignee_id, person)).map((t) => ({
    ...t, project: projects?.find((p) => p.id === t.project_id)?.name ?? "",
    latest: (replies ?? []).reduce((last, r) => (r.ticket_id === t.id && r.created_at > last ? r.created_at : last), t.created_at),
  }));
  const shown = all.filter((t) => (!status || t.status === status) && (!q || [ticketNumber(t.number), t.title, t.customer, t.project].some((x) => x.toLowerCase().includes(q))))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || Number(b.priority === "high") - Number(a.priority === "high") || b.latest.localeCompare(a.latest));
  return (
    <ListPage title="Tickets" addLabel="Add ticket" addHref="/tickets/new" query={query} onQuery={setQuery} loading={!tickets || !replies || !projects}
      summary="Questions and problems from your clients."
      filters={<OwnerFilter value={person} onChange={setPerson} mine="My tickets" label="Filter by person" />}
      top={<div role="group" aria-label="Filter by status" className="card grid grid-cols-3 divide-x divide-line overflow-hidden">{ORDER.map((s) => (
        <button key={s} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)} className="px-3 py-4 text-left transition-colors hover:bg-page focus-visible:-outline-offset-2 aria-pressed:bg-pick sm:px-5">
          <span className="block text-sm text-muted">{TICKET_STATUSES[s].label}</span><span className="mt-1 block text-xl font-semibold tabular-nums">{all.filter((t) => t.status === s).length}</span></button>))}</div>}
      empty={shown.length ? undefined : tickets?.length ? "No tickets match." : "No tickets yet. Clients can send them from their page, or you can add one."}>
      <table className="w-full table-fixed">
        <thead className="border-b border-line text-sm text-muted"><tr>
          <th className={`${cell} font-medium`}>Ticket</th><th className={`${cell} w-60 font-medium max-lg:hidden`}>Project</th><th className={`${cell} w-28 font-medium max-md:hidden`}>Person</th>
          <th className={`${cell} w-40 font-medium max-sm:hidden`}>Status</th><th className={`${cell} w-28 !text-right font-medium`}>Last update</th>
        </tr></thead>
        <tbody className="divide-y divide-line">{shown.map((t, i) => (
          <motion.tr key={t.id} {...rowMotion(i)} onClick={() => router.push(`/tickets/${t.id}`)} className="cursor-pointer transition-colors hover:bg-page">
            <td className={cell}><Link href={`/tickets/${t.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium hover:underline">{t.title}</Link>
              <span className="block truncate text-sm text-muted">{ticketNumber(t.number)}{t.customer && `, ${t.customer}`}{t.priority === "high" && t.status !== "solved" && <span className="text-danger">, high priority</span>}</span><span className="sm:hidden"><Tag {...TICKET_STATUSES[t.status]} /></span></td>
            <td className={`${cell} truncate max-lg:hidden`}>{t.project || <span className="text-muted">None</span>}</td><td className={`${cell} max-md:hidden`}><Owner id={t.assignee_id} /></td>
            <td className={`${cell} max-sm:hidden`}><Tag {...TICKET_STATUSES[t.status]} /></td><td className={`${cell} !text-right text-sm text-muted`}>{shortDate(new Date(t.latest))}</td>
          </motion.tr>))}</tbody>
      </table>
    </ListPage>
  );
}
