import type { Settings } from "./records";
import type { Project } from "./leads";
import type { Quote } from "./quotes";
import type { Reply, Ticket } from "./service";
import type { ClientProject, Invoice } from "./work";

// What people who aren't logged in can see and send.

export type EnquiryForm = { business_name: string; phone: string };
export type Enquiry = { name: string; company: string; email: string; phone: string; project: Project; message: string };

export type Business = Pick<Settings, "business_name" | "address" | "email" | "phone" | "tax_number">;
export type QuoteDocument = Pick<Quote, "number" | "customer" | "company" | "email" | "status" | "issued" | "valid_until" | "currency" | "tax_name" | "tax_rate" | "items" | "notes">;
export type PublicQuote = { quote: QuoteDocument & Pick<Quote, "answered_by" | "updated_at">; from: Business };
/** `version` is the quote's updated_at when the customer opened it. */
export type QuoteAnswer = { version: string; accept: boolean; name: string; note: string };

export type InvoiceDocument = Pick<Invoice, "number" | "customer" | "company" | "email" | "issued" | "due" | "paid_on" | "currency" | "tax_name" | "tax_rate" | "items" | "notes">;
export type ClientReply = Pick<Reply, "id" | "body" | "created_at"> & { from_client: boolean; name: string };
export type ClientTicket = Pick<Ticket, "id" | "number" | "title" | "body" | "status" | "created_at"> & { replies: ClientReply[] };
export type ClientPage = {
  project: Pick<ClientProject, "name" | "company" | "status" | "start_date" | "due_date" | "milestones"> & { progress: number };
  invoices: (InvoiceDocument & Pick<Invoice, "status">)[]; tickets: ClientTicket[]; from: Business;
};
/** Without a ticket, it starts a new one. */
export type ClientMessage = { ticket: string | null; name: string; title: string; body: string };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);
export const looksLikeEmail = (s: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(s);
