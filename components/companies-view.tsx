"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isClosed, total } from "@/lib/leads";
import { sameName } from "@/lib/records";
import { useCrm, useMoney } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";

export function CompaniesView() {
  const { companies, contacts = [], leads = [] } = useCrm();
  const { whole: money } = useMoney();
  const router = useRouter();
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = (companies ?? [])
    .filter((c) => !q || [c.name, c.industry, c.city].some((text) => text.toLowerCase().includes(q)))
    .map((c) => {
      const deals = leads.filter((l) => sameName(l.company, c.name));
      return { ...c, deals, people: contacts.filter((p) => p.company_id === c.id), open: total(deals.filter((l) => !isClosed(l))), won: total(deals.filter((l) => l.stage === "won")) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
      <ListPage title="Companies" addLabel="Add company" addHref="/companies/new" query={query} onQuery={setQuery} loading={!companies}
        summary={`${shown.length} ${shown.length === 1 ? "company" : "companies"}, ${money(total(shown.flatMap((c) => c.deals.filter((l) => !isClosed(l)))))} in open deals`}
        empty={shown.length ? undefined : companies?.length ? "No companies match that search." : "No companies yet. Add one here, or add a lead with a company name."}>
        <table className="w-full">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th className={`${cell} font-medium`}>Company</th><th className={`${cell} font-medium max-md:hidden`}>Industry</th><th className={`${cell} font-medium max-md:hidden`}>City</th>
              <th className={`${cell} !text-right font-medium max-sm:hidden`}>Contacts</th><th className={`${cell} !text-right font-medium`}>Open deals</th><th className={`${cell} !text-right font-medium max-sm:hidden`}>Won</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((c, i) => (
              <motion.tr key={c.id} {...rowMotion(i)} onClick={() => router.push(`/companies/${c.id}`)} className="cursor-pointer transition-colors hover:bg-page">
                <td className={cell}>
                  <Link href={`/companies/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{c.name}</Link>
                  <span className="block text-sm text-muted md:hidden">{[c.industry, c.city].filter(Boolean).join(", ")}</span>
                </td>
                <td className={`${cell} max-md:hidden`}>{c.industry}</td><td className={`${cell} max-md:hidden`}>{c.city}</td>
                <td className={`${cell} !text-right tabular-nums max-sm:hidden`}>{c.people.length}</td>
                <td className={`${cell} !text-right tabular-nums`}>{c.open ? money(c.open) : <span className="text-muted">None</span>}</td>
                <td className={`${cell} !text-right tabular-nums max-sm:hidden`}>{c.won ? money(c.won) : <span className="text-muted">None</span>}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </ListPage>
  );
}
