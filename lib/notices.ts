import { day, isClosed } from "./leads";
import { quoteNumber } from "./quotes";
import type { Data, Member } from "./records";
import { ticketNumber } from "./service";
import { addDays, invoiceNumber, invoiceState } from "./work";

export type Notice = { id: string; at: string; kind: "task" | "lead" | "enquiry" | "proposal" | "invoice" | "ticket"; title: string; detail: string; href: string };

const midnight = (date: string) => new Date(`${date}T00:00`).toISOString();

/**
 * What needs a person's attention, newest first. It is worked out from the records, so an item
 * goes away by itself once it is dealt with. Admins also hear about work nobody else would.
 */
export function noticesFor(me: Member, { tasks, leads, quotes, invoices, tickets, replies, projects }: Data, today = day()): Notice[] {
  const admin = me.role === "admin";
  const mine = (owner: string | null | undefined) => owner === me.id || (!owner && admin);
  const project = (id: string | null) => projects.find((p) => p.id === id);
  const list: Notice[] = [];

  for (const t of tasks) if (t.assignee_id === me.id && t.status !== "done" && t.due && t.due <= today)
    list.push({ id: `task-${t.id}`, at: midnight(t.due), kind: "task", title: t.due === today ? "Task due today" : "Task is late", detail: t.title, href: `/tasks/${t.id}` });
  for (const l of leads) {
    if (l.source === "website" && l.stage === "new" && !l.owner_id) list.push({ id: `enquiry-${l.id}`, at: l.created_at, kind: "enquiry", title: "New enquiry, not assigned yet", detail: [l.name, l.company].filter(Boolean).join(", "), href: `/leads?id=${l.id}` });
    else if (!isClosed(l) && l.follow_up && l.follow_up <= today && mine(l.owner_id)) list.push({ id: `lead-${l.id}`, at: midnight(l.follow_up), kind: "lead", title: l.follow_up === today ? "Follow up today" : "Follow-up is late", detail: [l.name, l.company].filter(Boolean).join(", "), href: `/leads?id=${l.id}` });
  }
  for (const q of quotes) if (q.answered_at && (admin || leads.find((l) => l.id === q.lead_id)?.owner_id === me.id))
    list.push({ id: `quote-${q.id}`, at: q.answered_at, kind: "proposal", title: `Proposal ${q.status === "accepted" ? "accepted" : "declined"}`, detail: `${quoteNumber(q.number)}, ${q.company || q.customer}`, href: `/proposals/${q.id}` });
  for (const i of invoices) if (invoiceState(i, today) === "late" && (admin || project(i.project_id)?.owner_id === me.id))
    list.push({ id: `invoice-${i.id}`, at: midnight(addDays(i.due, 1)), kind: "invoice", title: "Invoice is late", detail: `${invoiceNumber(i.number)}, ${i.company || i.customer}`, href: `/invoices/${i.id}` });
  for (const t of tickets) if (t.status === "open" && (t.assignee_id === me.id || !t.assignee_id)) {
    const last = replies.filter((r) => r.ticket_id === t.id && !r.member_id && r.author).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (last || t.from_client) list.push({ id: `ticket-${t.id}`, at: last?.created_at ?? t.created_at, kind: "ticket", title: last ? "A client replied" : "New support ticket", detail: `${ticketNumber(t.number)}, ${t.title}`, href: `/tickets/${t.id}` });
  }
  return list.sort((a, b) => b.at.localeCompare(a.at));
}
export const isUnread = (n: Notice, me: Member) => !me.seen_at || new Date(n.at) > new Date(me.seen_at);
