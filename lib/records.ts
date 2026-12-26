import type { Lead, LeadInput } from "./leads";
import type { Quote, QuoteInput } from "./quotes";
import type { Reply, ReplyInput, Template, TemplateInput, Ticket, TicketInput, TimeEntry, TimeInput } from "./service";
import type { ClientProject, Invoice, InvoiceInput, ProjectInput, Task, TaskInput } from "./work";

export const EVENT_KINDS = { call: "Call", meeting: "Meeting", workshop: "Workshop", launch: "Launch" } as const;
export type EventKind = keyof typeof EVENT_KINDS;

type Saved = { id: string; created_at: string };
export type CompanyInput = { name: string; industry: string; website: string; phone: string; city: string };
export type ContactInput = { name: string; role: string; email: string; phone: string; company_id: string | null };
export type EventInput = { title: string; kind: EventKind; date: string; time: string | null; notes: string; lead_id: string | null };
export type Company = CompanyInput & Saved;
export type Contact = ContactInput & Saved;
export type CalendarEvent = EventInput & Saved;

export type Rows = { leads: Lead; companies: Company; contacts: Contact; events: CalendarEvent; quotes: Quote; projects: ClientProject; tasks: Task; invoices: Invoice; templates: Template; times: TimeEntry; tickets: Ticket; replies: Reply };
export type Inputs = { leads: LeadInput; companies: CompanyInput; contacts: ContactInput; events: EventInput; quotes: QuoteInput; projects: ProjectInput; tasks: TaskInput; invoices: InvoiceInput; templates: TemplateInput; times: TimeInput; tickets: TicketInput; replies: ReplyInput };
export type Table = keyof Rows;
export type Data = { [T in Table]: Rows[T][] };
export const TABLES: Table[] = ["leads", "companies", "contacts", "events", "quotes", "projects", "tasks", "invoices", "templates", "times", "tickets", "replies"];

export type Settings = {
  business_name: string; address: string; email: string; phone: string; tax_number: string;
  /** Lead values are in this currency. Proposals start with it and the tax, then keep their own. */
  currency: string; tax_name: string; tax_rate: number;
  enquiry_form: boolean; form_key: string;
};

/** Admins can also delete records, change company settings and manage the team. */
export const ROLES = { admin: "Admin", staff: "Staff" } as const;
export type Role = keyof typeof ROLES;
export type Member = { id: string; name: string; email: string; role: Role; reminders: boolean; /** Notifications older than this have been read. */ seen_at: string | null; created_at: string };
export type Invite = { email: string; role: Role; created_at: string };

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A safe link for a website typed with or without https://, or undefined if it isn't one. */
export function websiteUrl(text: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return text.trim() && url.hostname.includes(".") ? url.href : undefined;
  } catch {
    return undefined;
  }
}
