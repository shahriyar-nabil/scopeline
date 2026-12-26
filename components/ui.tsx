"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { scoreLead, STAGES, type Lead, type Stage } from "@/lib/leads";
import { useCrm } from "./crm-provider";

export function Avatar({ name, large }: { name: string; large?: boolean }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words.at(-1) : ""].map((w) => [...(w ?? "")][0] ?? "").join("");
  return (
    <span aria-hidden
      className={`grid shrink-0 place-items-center rounded-full border border-line bg-page font-semibold uppercase text-muted ${large ? "size-14 text-lg" : "size-9 text-xs"}`}>
      {initials}
    </span>
  );
}

/** A coloured dot and a word. */
export function Tag({ label, color }: { label: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm">
      <span aria-hidden className="size-2 shrink-0 rounded-full transition-colors" style={{ background: color }} />
      {label}
    </span>
  );
}
export const StageTag = ({ stage }: { stage: Stage }) => <Tag label={STAGES[stage]} color={`var(--s-${stage})`} />;

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <span className="flex items-center gap-3">
      <span role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-line">
        <span className="grow-x block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${value}%` }} />
      </span>
      <span className="w-10 text-right text-sm tabular-nums">{value}%</span>
    </span>
  );
}

export function Score({ lead }: { lead: Lead }) {
  const { score } = scoreLead(lead);
  return (
    <span className="relative grid size-9 shrink-0 place-items-center text-xs font-semibold tabular-nums" title={`Priority score ${score} out of 100`}>
      <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3">
        <circle cx="18" cy="18" r="16" stroke="var(--line)" />
        <circle cx="18" cy="18" r="16" stroke="var(--brand)" strokeLinecap="round" pathLength="100" strokeDasharray={`${score} 100`} className="transition-all duration-500" />
      </svg>
      <span className="sr-only">Score </span>{score}
    </span>
  );
}

/** A number that counts up to its value, and on to the next value when it changes. */
export function CountUp({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    const paint = (n: number) => {
      shown.current = n;
      if (node.current) node.current.textContent = format(Math.round(n));
    };
    if (reduced) return paint(value);
    const run = animate(shown.current, value, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1], onUpdate: paint });
    return () => run.stop();
  }, [value, format, reduced]);
  return <span ref={node} className="tabular-nums" />;
}

export function LoadError() {
  const { error, load } = useCrm();
  return <div role="alert" className="p-6">Couldn’t load your data: {error}<button onClick={load} className="btn mt-3 flex">Try again</button></div>;
}

export function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-line ${className}`} />;
}

/** The first name of whoever looks after a record. */
export function Owner({ id }: { id: string | null }) {
  const { members } = useCrm();
  return <span className="whitespace-nowrap text-sm text-muted"><span className="sr-only">Owner: </span>{members?.find((m) => m.id === id)?.name.split(" ")[0] ?? "Unassigned"}</span>;
}

const NOBODY = "none";
export const ownedBy = (ownerId: string | null, filter: string) => !filter || ownerId === (filter === NOBODY ? null : filter);

export function OwnerFilter({ value, onChange, mine = "My leads", label = "Filter by owner", none = true, className = "w-40" }: { value: string; mine?: string; label?: string; /** Offers records without anyone. */ none?: boolean; onChange: (value: string) => void; className?: string }) {
  const { me, members = [] } = useCrm();
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`field mt-0 ${className}`}>
      <option value="">Everyone</option>
      {me && <option value={me.id}>{mine}</option>}
      {none && <option value={NOBODY}>Unassigned</option>}
      {members.filter((m) => m.id !== me?.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
  );
}
