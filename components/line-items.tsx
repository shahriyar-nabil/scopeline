"use client";

import { Plus, Trash2 } from "lucide-react";
import { lineTotal, type QuoteItem, type quoteTotals } from "@/lib/quotes";

export type Line = { key: number; description: string; quantity: string; price: string };

export const toLines = (items: QuoteItem[]): Line[] => items.map((i, key) => ({ key, description: i.description, quantity: String(i.quantity), price: String(i.price) }));
export const toItems = (lines: Line[]): QuoteItem[] =>
  lines.filter((l) => l.description.trim()).map((l) => ({ description: l.description.trim(), quantity: Number(l.quantity) || 0, price: Number(l.price) || 0 }));
/** What is wrong with the lines, or nothing. */
export const checkLines = (lines: Line[]) =>
  lines.some((l) => !l.description.trim() && Number(l.price)) ? "Describe every line that has a price." : !toItems(lines).length ? "Add at least one line with a description." : "";

/** The priced lines of a proposal or invoice. */
export function LineItems({ title, lines, onChange, exact }: { title: string; lines: Line[]; onChange: (lines: Line[]) => void; exact: (n: number) => string }) {
  const edit = (key: number, values: Partial<Line>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...values } : l)));
  return (
    <fieldset className="border-t border-line p-5 lg:p-6">
      <legend className="sr-only">Lines</legend>
      <h2 className="font-semibold">{title}</h2>
      <div aria-hidden className="mt-3 grid grid-cols-[1fr_5rem_8rem_7rem_2.5rem] gap-2 text-sm text-muted max-sm:hidden"><span>Description</span><span>Quantity</span><span>Price each</span><span className="text-right">Amount</span></div>
      <ul className="mt-2 grid gap-3">
        {lines.map((l, i) => (
          <li key={l.key} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2 max-sm:border-b max-sm:border-line max-sm:pb-3 sm:grid-cols-[1fr_5rem_8rem_7rem_auto]">
            <input aria-label={`Line ${i + 1} description`} placeholder="Description" value={l.description} onChange={(e) => edit(l.key, { description: e.target.value })} className="field mt-0 max-sm:col-span-3" />
            <input aria-label={`Line ${i + 1} quantity`} placeholder="Qty" type="number" min="0" step="any" value={l.quantity} onChange={(e) => edit(l.key, { quantity: e.target.value })} className="field mt-0" />
            <input aria-label={`Line ${i + 1} price each`} placeholder="Price each" type="number" min="0" step="0.01" value={l.price} onChange={(e) => edit(l.key, { price: e.target.value })} className="field mt-0" />
            <span className="text-right tabular-nums max-sm:hidden">{exact(lineTotal({ description: "", quantity: Number(l.quantity) || 0, price: Number(l.price) || 0 }))}</span>
            <button type="button" aria-label={`Remove line ${i + 1}`} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} className="grid size-10 place-items-center rounded-md text-muted hover:bg-page hover:text-danger"><Trash2 size={17} strokeWidth={1.75} /></button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onChange([...lines, { key: Math.max(-1, ...lines.map((l) => l.key)) + 1, description: "", quantity: "1", price: "" }])} className="btn mt-3"><Plus size={16} />Add line</button>
    </fieldset>
  );
}

export function Totals({ totals, taxName, exact }: { totals: ReturnType<typeof quoteTotals>; taxName: string; exact: (n: number) => string }) {
  return (
    <dl className="grid grid-cols-2 gap-y-2 border-t border-line p-5 tabular-nums [&>dd]:text-right">
      <dt className="text-muted">Subtotal</dt><dd>{exact(totals.net)}</dd><dt className="text-muted">{taxName}</dt><dd>{exact(totals.tax)}</dd>
      <dt className="text-lg font-semibold">Total</dt><dd className="text-lg font-semibold">{exact(totals.gross)}</dd>
    </dl>
  );
}
