"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useCrm } from "./crm-provider";
import { LoadError, Skeleton } from "./ui";

type Props = {
  title: string; summary: string; addLabel: string; addHref: string;
  query: string; onQuery: (text: string) => void;
  loading: boolean; empty?: string; filters?: React.ReactNode; /** Shown between the heading and the table. */ top?: React.ReactNode; /** Leaves out the card, for pages that show cards of their own. */ plain?: boolean; children: React.ReactNode;
};

/** Heading, search and card shared by the Companies and Contacts tables. */
export function ListPage({ title, summary, addLabel, addHref, query, onQuery, loading, empty, filters, top, plain, children }: Props) {
  const { error } = useCrm();
  if (error) return <LoadError />;
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 sm:basis-56"><h1 className="text-2xl font-semibold">{title}</h1><p className="text-muted">{loading ? "Loading…" : summary}</p></div>
          <label className="relative max-sm:order-last max-sm:w-full">
            <span className="sr-only">Search {title.toLowerCase()}</span>
            <Search size={16} className="absolute left-3 top-3 text-muted" />
            <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search" className="field mt-0 pl-9 sm:w-64" />
          </label>
          {filters && <div className="max-sm:order-last max-sm:w-full max-sm:[&>select]:w-full">{filters}</div>}
          <Link href={addHref} className="btn btn-main"><Plus size={16} />{addLabel}</Link>
        </div>
        {top && !loading && <div className="mt-5">{top}</div>}
        <div className={plain && !loading && !empty ? "mt-5" : "mt-5 card overflow-hidden"}>
          {loading ? <div className="grid gap-3 p-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11" />)}</div>
            : empty ? <p className="p-6 text-muted">{empty}</p> : children}
        </div>
      </div>
    </main>
  );
}

export const cell = "px-4 py-3 text-left align-middle";
export const rowMotion = (i: number) => ({
  initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i * 0.025, 0.3), duration: 0.25 },
});
