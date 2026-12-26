"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PROJECTS, STAGES } from "@/lib/leads";
import { quoteNumber } from "@/lib/quotes";
import { TICKET_STATUSES, ticketNumber } from "@/lib/service";
import { INVOICE_STATUSES, invoiceNumber, invoiceState, PROJECT_STATUSES, TASK_STATUSES } from "@/lib/work";
import { useCrm } from "./crm-provider";

type Hit = { href: string; title: string; detail: string; group: string };

export function GlobalSearch() {
  const { leads = [], companies = [], contacts = [], quotes = [], projects = [], tasks = [], invoices = [], tickets = [], templates = [] } = useCrm();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  function find<T>(group: string, rows: T[], text: (row: T) => string[], hit: (row: T) => Omit<Hit, "group">): Hit[] {
    return rows.filter((row) => { const all = text(row).join(" ").toLowerCase(); return words.every((w) => all.includes(w)); })
      .slice(0, 5).map((row) => ({ group, ...hit(row) }));
  }
  const companyName = (id: string | null) => companies.find((c) => c.id === id)?.name ?? "";
  const hits = !words.length ? [] : [
    ...find("Leads", leads, (l) => [l.name, l.company, l.email, l.phone, l.city, PROJECTS[l.project]], (l) => ({ href: `/leads?id=${l.id}`, title: l.name, detail: [l.company, STAGES[l.stage]].filter(Boolean).join(", ") })),
    ...find("Companies", companies, (c) => [c.name, c.industry, c.city, c.website, c.phone], (c) => ({ href: `/companies/${c.id}`, title: c.name, detail: [c.industry, c.city].filter(Boolean).join(", ") })),
    ...find("Contacts", contacts, (c) => [c.name, c.role, c.email, c.phone, companyName(c.company_id)], (c) => ({ href: `/contacts/${c.id}`, title: c.name, detail: [c.role, companyName(c.company_id)].filter(Boolean).join(", ") })),
    ...find("Proposals", quotes, (q) => [quoteNumber(q.number), q.customer, q.company], (q) => ({ href: `/proposals/${q.id}`, title: quoteNumber(q.number), detail: q.company || q.customer })),
    ...find("Projects", projects, (p) => [p.name, p.company], (p) => ({ href: `/projects/${p.id}`, title: p.name, detail: [p.company, PROJECT_STATUSES[p.status].label].filter(Boolean).join(", ") })),
    ...find("Tasks", tasks, (t) => [t.title], (t) => ({ href: `/tasks/${t.id}`, title: t.title, detail: [projects.find((p) => p.id === t.project_id)?.name, TASK_STATUSES[t.status].label].filter(Boolean).join(", ") })),
    ...find("Invoices", invoices, (i) => [invoiceNumber(i.number), i.customer, i.company], (i) => ({ href: `/invoices/${i.id}`, title: invoiceNumber(i.number), detail: `${i.company || i.customer}, ${INVOICE_STATUSES[invoiceState(i)].label.toLowerCase()}` })),
    ...find("Tickets", tickets, (t) => [ticketNumber(t.number), t.title, t.customer], (t) => ({ href: `/tickets/${t.id}`, title: t.title, detail: `${ticketNumber(t.number)}, ${TICKET_STATUSES[t.status].label.toLowerCase()}` })),
    ...find("Ready-made proposals", templates, (t) => [t.name, PROJECTS[t.type]], (t) => ({ href: `/proposals/templates/${t.id}`, title: t.name, detail: PROJECTS[t.type] })),
  ];
  const showing = open && words.length > 0;

  function go(hit?: Hit) {
    if (!hit) return;
    setOpen(false);
    setQuery("");
    input.current?.blur();
    router.push(hit.href);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
    if (e.key === "Enter") { e.preventDefault(); go(hits[active]); }
    if (hits.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setActive((active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
    }
  }

  return (
    <div className="relative w-full md:w-80">
      <Search size={16} className="absolute left-3 top-3 text-muted" />
      <input ref={input} type="search" role="combobox" aria-label="Search everything" aria-expanded={showing} aria-controls="search-results" aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={showing && hits.length ? `hit-${active}` : undefined} placeholder="Search everything" value={query}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
        className="field mt-0 pl-9 pr-16" />
      {!query && <kbd className="pointer-events-none absolute right-3 top-2.5 font-sans text-xs leading-5 text-muted max-md:hidden">Ctrl K</kbd>}
      {/* Keep focus in the box while clicking a result. */}
      <div id="search-results" role="listbox" aria-label="Results" hidden={!showing} onMouseDown={(e) => e.preventDefault()}
        className="absolute inset-x-0 top-full z-30 mt-2 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-panel p-2 shadow-xl">
        {hits.map((h, i) => (
          <div key={h.href}>
            {h.group !== hits[i - 1]?.group && <p role="presentation" className="px-3 pb-1 pt-2 text-sm text-muted">{h.group}</p>}
            <div id={`hit-${i}`} role="option" aria-selected={i === active} onClick={() => go(h)} onMouseMove={() => setActive(i)} className="cursor-pointer rounded-md px-3 py-2 aria-selected:bg-pick">
              <span className="block truncate font-medium">{h.title}</span><span className="block truncate text-sm text-muted">{h.detail}</span>
            </div>
          </div>
        ))}
        {showing && !hits.length && <p className="p-3 text-muted">Nothing matches “{query.trim()}”.</p>}
      </div>
    </div>
  );
}
