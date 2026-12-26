import type { Project as ProjectType } from "./leads";
import { day } from "./leads";
import { moneyIn } from "./money";
import { lineTotal, quoteTotals, type Quote, type QuoteItem } from "./quotes";

// What happens after a deal is won: the project, its tasks and its invoices.

type Saved = { id: string; created_at: string };
type Look = { label: string; color: string };
const colors = { grey: "var(--s-new)", blue: "var(--s-proposal)", amber: "var(--s-discovery)", green: "var(--s-won)", pale: "var(--s-lost)", red: "var(--danger)" };

export const PROJECT_STATUSES = {
  planning: { label: "Planning", color: colors.grey },
  active: { label: "In progress", color: colors.blue },
  paused: { label: "On hold", color: colors.pale },
  done: { label: "Finished", color: colors.green },
} satisfies Record<string, Look>;
export type ProjectStatus = keyof typeof PROJECT_STATUSES;

export type Milestone = { title: string; due: string | null; done: boolean };
export type ProjectInput = {
  name: string; company: string; lead_id: string | null; owner_id: string | null; type: ProjectType; status: ProjectStatus;
  start_date: string | null; due_date: string | null; /** In the company's currency. */ budget: number; milestones: Milestone[]; notes: string;
  /** Whether the client's page is on. */ portal: boolean;
};
export type ClientProject = ProjectInput & Saved & { /** The secret part of the client's link. */ token: string };

export const TASK_STATUSES = {
  todo: { label: "To do", color: colors.grey },
  doing: { label: "In progress", color: colors.blue },
  review: { label: "Review", color: colors.amber },
  done: { label: "Done", color: colors.green },
} satisfies Record<string, Look>;
export type TaskStatus = keyof typeof TASK_STATUSES;
export const PRIORITIES = { high: "High", normal: "Normal", low: "Low" } as const;
export type Priority = keyof typeof PRIORITIES;
export type TaskInput = { project_id: string | null; title: string; status: TaskStatus; priority: Priority; assignee_id: string | null; due: string | null; notes: string };
export type Task = TaskInput & Saved;

export const INVOICE_STATUSES = {
  draft: { label: "Draft", color: colors.grey },
  sent: { label: "Waiting", color: colors.blue },
  paid: { label: "Paid", color: colors.green },
  late: { label: "Late", color: colors.red },
} satisfies Record<string, Look>;
export type InvoiceInput = {
  project_id: string | null; quote_id: string | null; customer: string; company: string; email: string; status: "draft" | "sent" | "paid";
  issued: string; due: string; paid_on: string | null; currency: string; tax_name: string; tax_rate: number; items: QuoteItem[]; notes: string;
};
export type Invoice = InvoiceInput & Saved & { number: number };

export const invoiceNumber = (n: number) => `INV-${String(n).padStart(4, "0")}`;
/** "Late" isn't saved. It follows from the due date. */
export const invoiceState = (i: Invoice, today = day()): keyof typeof INVOICE_STATUSES => (i.status === "sent" && i.due < today ? "late" : i.status);
export const isLate = (due: string | null, done: boolean, today = day()) => !done && !!due && due < today;

/** Share of a project's work that is finished, from 0 to 100. Without tasks it goes by milestones. */
export function progress(project: ClientProject, tasks: Task[]) {
  if (project.status === "done") return 100;
  const own = tasks.filter((t) => t.project_id === project.id);
  const [done, all] = own.length ? [own.filter((t) => t.status === "done").length, own.length] : [project.milestones.filter((m) => m.done).length, project.milestones.length];
  return all ? Math.round((done / all) * 100) : 0;
}

/** Adds up documents. Different currencies can't be added together, so each gets its own total. */
export function sumOf(docs: Pick<Quote, "currency" | "items" | "tax_rate">[], currency: string) {
  const totals = new Map<string, number>();
  for (const d of docs) totals.set(d.currency, (totals.get(d.currency) ?? 0) + quoteTotals(d).gross);
  return totals.size ? [...totals].map(([c, n]) => moneyIn(c).exact(n)).join(" + ") : moneyIn(currency).exact(0);
}

/** Splits an amount by percentages. The last part takes what rounding leaves, so the parts always add up. */
export function splitAmount(net: number, percents: number[]) {
  const cents = Math.round(net * 100);
  const parts = percents.map((p) => Math.round((cents * p) / 100));
  parts[parts.length - 1] += cents - parts.reduce((a, b) => a + b, 0);
  return parts.map((c) => c / 100);
}
export const netOf = (items: QuoteItem[]) => items.reduce((sum, i) => sum + lineTotal(i), 0);

/** A date some days after another, both as yyyy-mm-dd. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Four usual steps spread evenly across a project. */
export function usualMilestones(start: string, due: string): Milestone[] {
  const days = Math.max(0, (+new Date(due) - +new Date(start)) / 86400_000);
  return (["Design approved", "First version ready", "Testing finished", "Launch"]).map((title, i) => ({ title, done: false, due: addDays(start, Math.round((days * (i + 1)) / 4)) }));
}
