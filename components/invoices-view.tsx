"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { day, shortDate } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import { quoteTotals } from "@/lib/quotes";
import { INVOICE_STATUSES, invoiceNumber, invoiceState, sumOf } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";
import { Tag } from "./ui";

export function InvoicesView() {
  const { invoices, projects, settings } = useCrm();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const q = query.trim().toLowerCase(), today = day();
  const all = (invoices ?? []).map((i) => ({ ...i, state: invoiceState(i, today), project: projects?.find((p) => p.id === i.project_id)?.name ?? "" }));
  const shown = all.filter((i) => (!state || i.state === state) && (!q || [invoiceNumber(i.number), i.customer, i.company, i.project].some((t) => t.toLowerCase().includes(q)))).sort((a, b) => b.number - a.number);
  const currency = settings?.currency ?? "USD";
  const sums = [
    { id: "sent", label: "Waiting for payment" }, { id: "late", label: "Late" }, { id: "draft", label: "Not sent yet" }, { id: "paid", label: "Paid" },
  ].map((s) => ({ ...s, list: all.filter((i) => i.state === s.id) }));
  return (
    <ListPage title="Invoices" addLabel="Add invoice" addHref="/invoices/new" query={query} onQuery={setQuery} loading={!invoices || !settings}
      summary="What you have billed and what is still to come in."
      top={<div role="group" aria-label="Filter by status" className="card grid grid-cols-2 overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-line">{sums.map((s) => (
        <button key={s.id} aria-pressed={state === s.id} onClick={() => setState(state === s.id ? "" : s.id)} className="px-5 py-4 text-left transition-colors hover:bg-page focus-visible:-outline-offset-2 aria-pressed:bg-pick">
          <span className="block text-sm text-muted">{s.label} ({s.list.length})</span><span className={`mt-1 block text-xl font-semibold tabular-nums ${s.id === "late" && s.list.length ? "text-danger" : ""}`}>{sumOf(s.list, currency)}</span></button>))}</div>}
      empty={shown.length ? undefined : invoices?.length ? "No invoices match." : "No invoices yet. Add one here, or from an accepted proposal."}>
      <table className="w-full">
        <thead className="border-b border-line text-sm text-muted"><tr>
          <th className={`${cell} font-medium`}>Invoice</th><th className={`${cell} font-medium`}>Customer</th><th className={`${cell} font-medium max-lg:hidden`}>Project</th>
          <th className={`${cell} font-medium max-md:hidden`}>Due</th><th className={`${cell} font-medium max-sm:hidden`}>Status</th><th className={`${cell} !text-right font-medium`}>Total</th>
        </tr></thead>
        <tbody className="divide-y divide-line">{shown.map((i, n) => (
          <motion.tr key={i.id} {...rowMotion(n)} onClick={() => router.push(`/invoices/${i.id}`)} className="cursor-pointer transition-colors hover:bg-page">
            <td className={cell}><Link href={`/invoices/${i.id}`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap font-medium hover:underline">{invoiceNumber(i.number)}</Link><span className="block sm:hidden"><Tag {...INVOICE_STATUSES[i.state]} /></span></td>
            <td className={cell}>{i.customer}<span className="block text-sm text-muted">{i.company}</span></td><td className={`${cell} max-lg:hidden`}>{i.project || <span className="text-muted">None</span>}</td>
            <td className={`${cell} max-md:hidden ${i.state === "late" ? "font-medium text-danger" : ""}`}>{shortDate(i.due)}</td><td className={`${cell} max-sm:hidden`}><Tag {...INVOICE_STATUSES[i.state]} /></td>
            <td className={`${cell} !text-right tabular-nums`}>{moneyIn(i.currency).exact(quoteTotals(i).gross)}</td>
          </motion.tr>))}</tbody>
      </table>
    </ListPage>
  );
}
