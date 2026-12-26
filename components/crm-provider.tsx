"use client";

import { MotionConfig } from "motion/react";
import { createContext, useContext, useEffect, useState } from "react";
import type { Stage } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import { TABLES, type Data, type Inputs, type Member, type Rows, type Settings, type Table } from "@/lib/records";
import { store } from "@/lib/store";

type Team = { me?: Member; members?: Member[]; settings?: Settings };
type Crm = Partial<Data> & Team & {
  isAdmin: boolean;
  /** Fetches the people again after a change to the team or to yourself. */
  reloadTeam: () => Promise<void>;
  saveSettings: (settings: Settings) => Promise<void>;
  error: string;
  load: () => void;
  save: <T extends Table>(table: T, id: string | undefined, input: Inputs[T]) => Promise<Rows[T]>;
  /** Adds many records at once, for imports. */
  addMany: <T extends Table>(table: T, inputs: Inputs[T][]) => Promise<void>;
  /** Changes a few values. Shows them at once, then undoes them if saving fails. */
  patch: <T extends Table>(table: T, id: string, changes: Partial<Inputs[T]>) => Promise<void>;
  move: (leadId: string, stage: Stage) => Promise<void>;
  remove: (table: Table, id: string) => Promise<void>;
  /** Emails a proposal to its customer, which also marks it as sent and updates its lead. */
  sendQuote: (id: string, message: string) => Promise<void>;
};

const Context = createContext<Crm | null>(null);

export function useCrm() {
  const value = useContext(Context);
  if (!value) throw new Error("useCrm needs a CrmProvider");
  return value;
}

/** Formats amounts in the company's currency. */
export const useMoney = () => moneyIn(useCrm().settings?.currency ?? "USD");

/** Holds all records so moving between pages doesn't reload them. */
export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Partial<Data>>({});
  const [team, setTeam] = useState<Team>({});
  const [error, setError] = useState("");

  async function refresh(tables: Table[], quiet = false) {
    try {
      const lists = await Promise.all(tables.map((t) => store().list(t)));
      setData((all) => ({ ...all, ...Object.fromEntries(tables.map((t, i) => [t, [...lists[i]]])) }));
    } catch (e) {
      if (!quiet) setError((e as Error).message);
    }
  }
  async function loadTeam() {
    const me = await store().me(); // Also joins the team, so nothing can be read before this.
    const [members, settings] = await Promise.all([store().members(), store().settings()]);
    setTeam({ me: { ...me }, members: [...members], settings: { ...settings } });
  }
  function load() {
    setError("");
    loadTeam().then(() => refresh(TABLES), (e: Error) => setError(e.message));
  }
  useEffect(load, []);
  // Customers add enquiries, tickets and answers, so look for changes now and then, and when the user comes back to this tab.
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === "visible") refresh(["leads", "companies", "quotes", "tickets", "replies"], true); };
    document.addEventListener("visibilitychange", onReturn);
    const timer = setInterval(onReturn, 120_000); // Keeps notifications up to date while the tab stays open.
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onReturn); };
  }, []);

  function put<T extends Table>(table: T, row: Rows[T]) {
    setData((all) => {
      const rows = (all[table] ?? []) as Rows[T][];
      const known = rows.some((r) => r.id === row.id);
      return { ...all, [table]: known ? rows.map((r) => (r.id === row.id ? { ...row } : r)) : [...rows, row] };
    });
  }

  async function patch<T extends Table>(table: T, id: string, changes: Partial<Inputs[T]>) {
    const before = (data[table] as Rows[T][] | undefined)?.find((r) => r.id === id);
    if (!before) return;
    put(table, { ...before, ...changes });
    try {
      put(table, await store().update(table, id, changes));
    } catch (e) {
      put(table, before);
      throw e;
    }
  }

  const value: Crm = {
    ...data, ...team, error, load,
    isAdmin: team.me?.role === "admin",
    async reloadTeam() {
      await loadTeam();
      await refresh(["leads", "projects", "tasks", "times", "tickets"], true); // Removing someone unassigns their work.
    },
    async saveSettings(next) {
      const settings = await store().saveSettings(next);
      setTeam((all) => ({ ...all, settings: { ...settings } }));
    },
    async save(table, id, input) {
      const saved = id ? await store().update(table, id, input) : await store().create(table, input);
      put(table, saved);
      // The database keeps lead and company names in step, so fetch what it changed.
      if (table === "leads") await refresh(["companies"]);
      if (table === "companies" && id) await refresh(["leads", "projects"]);
      if (table === "replies") await refresh(["tickets"], true); // A reply also moves its ticket.
      return saved;
    },
    async addMany(table, inputs) {
      try {
        await store().createMany(table, inputs);
      } finally {
        await refresh(table === "leads" ? ["leads", "companies"] : [table]);
      }
    },
    patch,
    async move(id, stage) {
      if (data.leads?.find((l) => l.id === id)?.stage !== stage) await patch("leads", id, { stage });
    },
    async remove(table, id) {
      await store().remove(table, id);
      setData((all) => ({ ...all, [table]: (all[table] as { id: string }[]).filter((r) => r.id !== id) }));
      if (table === "leads") await refresh(["events", "quotes", "projects"]);
      if (table === "quotes") await refresh(["invoices"]);
      if (table === "projects") await refresh(["tasks", "invoices", "times", "tickets"]);
      if (table === "companies") await refresh(["contacts"]);
    },
    async sendQuote(id, message) {
      await store().sendQuote(id, message);
      await refresh(["quotes", "leads"], true);
    },
  };
  return <MotionConfig reducedMotion="user"><Context value={value}>{children}</Context></MotionConfig>;
}
