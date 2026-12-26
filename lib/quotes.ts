// People see these as "proposals". The code and database call them quotes.

export const QUOTE_STATUSES = { draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined" } as const;
export type QuoteStatus = keyof typeof QUOTE_STATUSES;

export type QuoteItem = { description: string; quantity: number; price: number };
export type QuoteInput = {
  lead_id: string | null; customer: string; company: string; email: string; status: QuoteStatus;
  issued: string; valid_until: string | null; currency: string; tax_name: string; tax_rate: number; items: QuoteItem[]; notes: string;
};
export type Quote = QuoteInput & { id: string; number: number; created_at: string; updated_at: string;
  /** The secret part of the customer's link. */
  token: string; sent_at: string | null; sent_to: string;
  /** Set only when the customer answers online. */
  answered_at: string | null; answered_by: string };

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const lineTotal = (item: QuoteItem) => round(item.quantity * item.price);

export function quoteTotals({ items, tax_rate }: Pick<Quote, "items" | "tax_rate">) {
  const net = round(items.reduce((sum, item) => sum + lineTotal(item), 0));
  const tax = round((net * Number(tax_rate)) / 100);
  return { net, tax, gross: round(net + tax) };
}

export const quoteNumber = (n: number) => `P-${String(n).padStart(4, "0")}`;
