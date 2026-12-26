import type { Project } from "./leads";
import type { QuoteItem } from "./quotes";
import type { Priority } from "./work";
import { addDays } from "./work";

// Ready-made proposals, time tracking and support tickets.

type Saved = { id: string; created_at: string };

/** A proposal to start from. Prices are in the company's currency. */
export type TemplateInput = { name: string; type: Project; items: QuoteItem[]; notes: string };
export type Template = TemplateInput & Saved;

/** Time one person spent on one day. The database fills in who. */
export type TimeInput = { project_id: string | null; date: string; minutes: number; note: string };
export type TimeEntry = TimeInput & Saved & { member_id: string | null };

export const TICKET_STATUSES = {
  open: { label: "Open", color: "var(--s-proposal)" },
  waiting: { label: "Waiting for client", color: "var(--s-discovery)" },
  solved: { label: "Solved", color: "var(--s-won)" },
} as const;
export type TicketStatus = keyof typeof TICKET_STATUSES;
export type TicketInput = { project_id: string | null; title: string; body: string; customer: string; status: TicketStatus; priority: Priority; assignee_id: string | null };
export type Ticket = TicketInput & Saved & { number: number; /** Sent from the client's page. */ from_client: boolean };
/** Internal notes are only for the team. */
export type ReplyInput = { ticket_id: string; body: string; internal: boolean };
/** Without a member, it is from the client named in `author`. */
export type Reply = ReplyInput & Saved & { member_id: string | null; author: string };

export const ticketNumber = (n: number) => `T-${String(n).padStart(4, "0")}`;

/** Reads "1.5", "1:30", "1h 30m" or "45m" as minutes. Null if it isn't a time of up to a day. */
export function readTime(text: string) {
  const t = text.trim().toLowerCase().replace(",", ".");
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(t), words = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/.exec(t);
  const minutes = /^\d*\.?\d+$/.test(t) ? Number(t) * 60 : clock ? Number(clock[1]) * 60 + Number(clock[2]) : t && words ? Number(words[1] ?? 0) * 60 + Number(words[2] ?? 0) : 0;
  const whole = Math.round(minutes);
  return whole >= 1 && whole <= 1440 ? whole : null;
}
export const showTime = (minutes: number) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ") || "0h";
export const minutesOf = (entries: TimeEntry[]) => entries.reduce((sum, e) => sum + e.minutes, 0);

/** The Monday of a date's week. */
export const weekStart = (date: string) => addDays(date, -((new Date(`${date}T00:00Z`).getUTCDay() + 6) % 7));
