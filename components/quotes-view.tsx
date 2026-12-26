"use client";

import { Files } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { shortDate } from "@/lib/leads";
import { QUOTE_STATUSES, quoteNumber, quoteTotals } from "@/lib/quotes";
import { moneyIn } from "@/lib/money";
import { useCrm } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";

export function QuotesView() {
  const { quotes } = useCrm();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (quotes ?? []).filter((x) => !q || [quoteNumber(x.number), x.customer, x.company, QUOTE_STATUSES[x.status]].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => b.number - a.number);
  const waiting = shown.filter((x) => x.status === "sent");
  // Different currencies can't be added together.
  const oneCurrency = new Set(waiting.map((x) => x.currency)).size === 1 ? waiting[0].currency : undefined;
  return (
    <ListPage title="Proposals" addLabel="Add proposal" addHref="/proposals/new" query={query} onQuery={setQuery} loading={!quotes}
      summary={`${waiting.length} waiting for an answer${oneCurrency ? `, worth ${moneyIn(oneCurrency).exact(waiting.reduce((sum, x) => sum + quoteTotals(x).gross, 0))}` : ""}`}
      filters={<Link href="/proposals/templates" className="btn max-sm:w-full"><Files size={16} />Ready-made</Link>}
      empty={shown.length ? undefined : quotes?.length ? "No proposals match that search." : "No proposals yet. Add one here, or from a lead."}>
      <table className="w-full">
        <thead className="border-b border-line text-sm text-muted"><tr>
          <th className={`${cell} font-medium`}>Proposal</th><th className={`${cell} font-medium`}>Customer</th><th className={`${cell} font-medium max-md:hidden`}>Issued</th>
          <th className={`${cell} font-medium max-sm:hidden`}>Status</th><th className={`${cell} !text-right font-medium`}>Total</th>
        </tr></thead>
        <tbody className="divide-y divide-line">{shown.map((x, i) => (
          <motion.tr key={x.id} {...rowMotion(i)} onClick={() => router.push(`/proposals/${x.id}`)} className="cursor-pointer transition-colors hover:bg-page">
            <td className={cell}><Link href={`/proposals/${x.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{quoteNumber(x.number)}</Link></td>
            <td className={cell}>{x.customer}<span className="block text-sm text-muted">{x.company}</span></td>
            <td className={`${cell} max-md:hidden`}>{shortDate(x.issued)}</td><td className={`${cell} max-sm:hidden`}>{QUOTE_STATUSES[x.status]}</td>
            <td className={`${cell} !text-right tabular-nums`}>{moneyIn(x.currency).exact(quoteTotals(x).gross)}</td>
          </motion.tr>))}</tbody>
      </table>
    </ListPage>
  );
}
