"use client";

import { FilePlus2 } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { PROJECTS } from "@/lib/leads";
import { quoteTotals } from "@/lib/quotes";
import { useCrm, useMoney } from "./crm-provider";
import { ListPage, rowMotion } from "./list-page";

export function TemplatesView() {
  const { templates, settings } = useCrm();
  const { whole: money } = useMoney();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (templates ?? []).filter((t) => !q || [t.name, PROJECTS[t.type], ...t.items.map((i) => i.description)].some((x) => x.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <ListPage title="Ready-made proposals" addLabel="Add ready-made" addHref="/proposals/templates/new" query={query} onQuery={setQuery} loading={!templates || !settings} plain
      summary="Write the scope and prices once, then start new proposals from them."
      empty={shown.length ? undefined : templates?.length ? "No ready-made proposals match." : "Nothing here yet. Add your first one, or open a proposal and choose “Save as ready-made”."}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[repeat(2,minmax(0,1fr))]">{shown.map((t, n) => (
        <motion.li key={t.id} {...rowMotion(n)} className="card flex flex-col p-5 lg:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0"><h2 className="break-words text-lg font-semibold"><Link href={`/proposals/templates/${t.id}`} className="hover:underline">{t.name}</Link></h2><p className="text-sm text-muted">{PROJECTS[t.type]}</p></div>
            <p className="shrink-0 text-lg font-semibold tabular-nums">{money(quoteTotals({ items: t.items, tax_rate: 0 }).net)}</p>
          </div>
          <ul className="mt-4 grid gap-1.5 border-t border-line pt-4 text-sm">{t.items.slice(0, 4).map((i, k) => <li key={k} className="flex justify-between gap-4"><span className="truncate">{i.description}</span><span className="shrink-0 tabular-nums text-muted">{i.quantity} × {money(i.price)}</span></li>)}
            {t.items.length > 4 && <li className="text-muted">And {t.items.length - 4} more</li>}</ul>
          <div className="mt-auto flex gap-2 pt-5"><Link href={`/proposals/new?template=${t.id}`} className="btn btn-main"><FilePlus2 size={16} />Use it</Link><Link href={`/proposals/templates/${t.id}`} className="btn">Edit</Link></div>
        </motion.li>))}</ul>
    </ListPage>
  );
}
