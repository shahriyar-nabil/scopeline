"use client";

import { Building2, CalendarDays, ChartColumn, ChevronRight, Clock, ContactRound, FileText, FileUp, FolderKanban, LayoutDashboard, LifeBuoy, ListChecks, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, ReceiptText, Search, Settings, SquareKanban, Sun, UserRoundSearch, Users, X } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { day, isClosed } from "@/lib/leads";
import { browserClient, demoMode } from "@/lib/supabase";
import { quoteNumber } from "@/lib/quotes";
import { invoiceNumber } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { GlobalSearch } from "./global-search";
import { LogoMark } from "./logo";
import { BellLink } from "./notices-view";

const PAGES = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/leads", label: "Leads", Icon: UserRoundSearch },
  { href: "/deals", label: "Deals", Icon: SquareKanban },
  { href: "/proposals", label: "Proposals", Icon: FileText },
  { href: "/projects", label: "Projects", Icon: FolderKanban },
  { href: "/tasks", label: "Tasks", Icon: ListChecks },
  { href: "/time", label: "Time", Icon: Clock },
  { href: "/tickets", label: "Tickets", Icon: LifeBuoy },
  { href: "/invoices", label: "Invoices", Icon: ReceiptText },
  { href: "/companies", label: "Companies", Icon: Building2 },
  { href: "/contacts", label: "Contacts", Icon: ContactRound },
  { href: "/calendar", label: "Calendar", Icon: CalendarDays },
  { href: "/reports", label: "Reports", Icon: ChartColumn },
];
// Pages that start a new group in the sidebar.
const GROUPS = ["/projects", "/companies"];
const TOOLS = [
  { href: "/import", label: "Import", Icon: FileUp },
  { href: "/team", label: "Team", Icon: Users },
  { href: "/settings", label: "Settings", Icon: Settings },
];
const TABS = ["/dashboard", "/leads", "/deals", "/calendar"];

/** The page a path belongs to: /companies/123 is part of /companies. */
const isWithin = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The open or closed state lives on <html> (see app/layout.tsx), so it is right from the first paint. */
export function Sidebar() {
  const path = usePathname();
  const { leads = [], tickets = [] } = useCrm();
  const today = day();
  const counts: Record<string, [number, string]> = {
    "/leads": [leads.filter((l) => !isClosed(l) && l.follow_up && l.follow_up <= today).length, "Follow-ups due"],
    "/tickets": [tickets.filter((t) => t.status === "open").length, "Open tickets"],
  };
  return (
    <aside id="sidebar" className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-hidden bg-[#0f2022] text-white transition-[width] duration-300 ease-out md:flex nav-closed:w-17">
      <Link href="/dashboard" className="flex h-16 shrink-0 items-center gap-3 px-5 text-lg font-semibold">
        <LogoMark className="size-7 shrink-0" /><span className="transition-opacity duration-200 nav-closed:opacity-0">Scopeline</span>
      </Link>
      <nav aria-label="Main" className="mt-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3">
        {[...PAGES, ...TOOLS].map(({ href, label, Icon }) => {
          const current = isWithin(path, href);
          return (
            <Link key={href} href={href} title={label} aria-current={current ? "page" : undefined}
              className={`relative flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 font-medium text-[#b3c7c6] transition-colors hover:bg-white/6 hover:text-white focus-visible:outline-white aria-[current]:text-white ${href === "/import" ? "mt-auto" : GROUPS.includes(href) ? "mt-4" : ""}`}>
              {current && <motion.span layoutId="nav-mark" className="absolute inset-0 rounded-lg bg-[#0b6b63]" transition={{ type: "spring", stiffness: 460, damping: 40 }} />}
              <Icon size={20} strokeWidth={1.75} className="relative shrink-0" />
              <span className="relative whitespace-nowrap transition-opacity duration-200 nav-closed:opacity-0">{label}</span>
              {counts[href]?.[0] > 0 && (
                <span className="absolute right-3 text-sm tabular-nums nav-closed:right-1.5 nav-closed:top-1 nav-closed:text-xs" title={counts[href][1]}>{counts[href][0]}<span className="sr-only"> {href === "/leads" ? "due" : "open"}</span></span>
              )}
            </Link>
          );
        })}
      </nav>
      {demoMode && <p className="w-60 shrink-0 border-t border-white/10 px-6 py-4 text-sm text-[#b3c7c6] transition-opacity nav-closed:opacity-0">Demo data. Changes are saved in this browser only.</p>}
    </aside>
  );
}

export function TopBar() {
  const [open, setOpen] = useState(true);
  const [searching, setSearching] = useState(false); // Small screens only: the box replaces the breadcrumbs.
  const path = usePathname();
  useEffect(() => setSearching(false), [path]);
  useEffect(() => setOpen(document.documentElement.dataset.nav !== "closed"), []);

  function toggleSidebar() {
    const next = open ? "closed" : "open";
    document.documentElement.dataset.nav = next;
    localStorage.setItem("nav", next);
    setOpen(!open);
  }
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
  }
  async function logOut() {
    await browserClient().auth.signOut({ scope: "local" });
    location.assign("/login");
  }
  const iconButton = "grid size-10 shrink-0 place-items-center rounded-md text-muted transition hover:bg-page hover:text-ink";
  const ToggleIcon = open ? PanelLeftClose : PanelLeftOpen;
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line bg-panel px-4">
      <button onClick={toggleSidebar} aria-expanded={open} aria-controls="sidebar" aria-label={open ? "Close sidebar" : "Open sidebar"} className={`${iconButton} max-md:hidden`}>
        <ToggleIcon size={20} strokeWidth={1.75} />
      </button>
      <LogoMark className={`mr-1 size-7 shrink-0 md:hidden ${searching ? "hidden" : ""}`} />
      <div className={`min-w-0 flex-1 ${searching ? "max-md:hidden" : ""}`}><Suspense><Breadcrumbs /></Suspense></div>
      <div className={searching ? "max-md:flex-1" : "max-md:hidden"}><GlobalSearch /></div>
      <button onClick={() => setSearching(!searching)} aria-label={searching ? "Close search" : "Open search"} aria-expanded={searching} className={`${iconButton} md:hidden`}>{searching ? <X size={19} strokeWidth={1.75} /> : <Search size={19} strokeWidth={1.75} />}</button>
      {!searching && <BellLink />}
      {demoMode && !searching && <span className="rounded border border-line px-2 py-0.5 text-xs text-muted max-sm:hidden md:hidden">Demo</span>}
      <button onClick={toggleTheme} aria-label="Switch between light and dark" className={`${iconButton} ${searching ? "max-md:hidden" : ""}`}>
        <Moon size={19} strokeWidth={1.75} className="dark:hidden" /><Sun size={19} strokeWidth={1.75} className="hidden dark:block" />
      </button>
      {!demoMode && <button onClick={logOut} aria-label="Log out" className={iconButton}><LogOut size={19} strokeWidth={1.75} /></button>}
    </header>
  );
}

function Breadcrumbs() {
  const path = usePathname();
  const { leads, companies, contacts, events, quotes, projects, tasks, invoices, templates, times, tickets } = useCrm();
  const quote = quotes?.find((q) => q.id === path.split("/")[2]);
  const invoice = invoices?.find((i) => i.id === path.split("/")[2]);
  const leadId = useSearchParams().get("id");
  const page = [...PAGES, ...TOOLS, { href: "/menu", label: "Menu" }, { href: "/notifications", label: "Notifications" }].find((p) => isWithin(path, p.href));
  if (!page) return <span className="flex-1" />;

  const id = path.split("/")[2] ?? (page.href === "/leads" ? leadId : null);
  const names: Record<string, [string, string | undefined]> = {
    "/leads": ["New lead", leads?.find((l) => l.id === id)?.name],
    "/companies": ["New company", companies?.find((c) => c.id === id)?.name],
    "/contacts": ["New contact", contacts?.find((c) => c.id === id)?.name],
    "/calendar": ["New event", events?.find((e) => e.id === id)?.title],
    "/projects": ["New project", projects?.find((p) => p.id === id)?.name],
    "/tasks": ["New task", tasks?.find((t) => t.id === id)?.title],
    "/invoices": ["New invoice", invoice && invoiceNumber(invoice.number)],
    "/proposals": ["New proposal", quote && quoteNumber(quote.number)],
    "/time": ["", times?.some((t) => t.id === id) ? "Entry" : undefined],
    "/tickets": ["New ticket", tickets?.find((t) => t.id === id)?.title],
  };
  // Ready-made proposals sit one level below Proposals.
  const [, , section, templateId] = path.split("/");
  const inTemplates = page.href === "/proposals" && section === "templates";
  const template = inTemplates && templateId && (templateId === "new" ? "New" : templates?.find((t) => t.id === templateId)?.name);
  const last = id && (id === "new" ? names[page.href]?.[0] : names[page.href]?.[1]);
  const crumbs = [
    ...(page.href === "/dashboard" ? [] : [{ label: "Dashboard", href: "/dashboard" }]),
    { label: page.label, href: page.href },
    ...(last ? [{ label: last, href: `${page.href}/${id}` }] : []),
    ...(last && path.endsWith("/edit") ? [{ label: "Edit", href: "" }] : []),
    ...(inTemplates ? [{ label: "Ready-made", href: "/proposals/templates" }] : []),
    ...(template ? [{ label: template, href: "" }] : []),
  ];
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const current = i === crumbs.length - 1;
          return (
            <li key={c.label} className={`flex items-center gap-1.5 ${i > 2 ? "shrink-0" : current || i > 1 ? "min-w-0" : ""} ${i === 0 && crumbs.length > 1 ? "max-sm:hidden" : ""}`}>
              {i > 0 && <ChevronRight size={15} aria-hidden className={`shrink-0 text-muted ${i === 1 ? "max-sm:hidden" : ""}`} />}
              {current ? <span aria-current="page" className="truncate font-medium">{c.label}</span>
                : <Link href={c.href} className="truncate text-muted transition-colors hover:text-ink hover:underline">{c.label}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Tab bar along the bottom of small screens. */
export function MobileNav() {
  const path = usePathname();
  const tabs = [...PAGES.filter((p) => TABS.includes(p.href)), { href: "/menu", label: "Menu", Icon: Menu }];
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-20 mt-auto grid grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map(({ href, label, Icon }) => {
        const current = isWithin(path, href) || (href === "/menu" && !TABS.some((t) => isWithin(path, t)));
        return (
          <Link key={href} href={href} aria-current={current ? "page" : undefined}
            className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted aria-[current]:text-brand">
            <Icon size={20} strokeWidth={1.75} />{label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Every page, for small screens where the tab bar can't hold them all. */
export function MenuView() {
  return (
    <main className="flex-1 p-4 lg:p-8">
      <h1 className="text-2xl font-semibold">Menu</h1>
      {demoMode && <p className="text-muted">Demo data. Changes are saved in this browser only.</p>}
      <ul className="card mt-4 max-w-3xl divide-y divide-line overflow-hidden">
        {[...PAGES, ...TOOLS].map(({ href, label, Icon }) => (
          <li key={href}><Link href={href} className="flex items-center gap-4 p-4 font-medium transition-colors hover:bg-page"><Icon size={20} strokeWidth={1.75} className="text-brand" />{label}<ChevronRight size={16} className="ml-auto text-muted" /></Link></li>
        ))}
      </ul>
    </main>
  );
}
