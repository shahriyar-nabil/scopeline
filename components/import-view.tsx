"use client";

import { FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { COLUMNS, guessColumns, planImport, readTable, type Cell, type Target } from "@/lib/import";
import { PROJECTS, SOURCES, STAGES, type Project, type Source, type Stage } from "@/lib/leads";
import { sameName } from "@/lib/records";
import { store } from "@/lib/store";
import { useCrm, useMoney } from "./crm-provider";
import { LoadError } from "./ui";

const LABELS: Record<Target, string> = { leads: "Leads", companies: "Companies", contacts: "Contacts" };
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const nouns: Record<Target, [string, string]> = { leads: ["lead", "leads"], companies: ["company", "companies"], contacts: ["contact", "contacts"] };
const show = (c: Cell) => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? ""));

const preview = (key: string, value: unknown, exact: (n: number) => string) =>
  key === "stage" ? STAGES[value as Stage] : key === "source" ? SOURCES[value as Source] : key === "value" ? exact(Number(value)) : key === "project" ? PROJECTS[value as Project] : String(value ?? "");

export function ImportView() {
  const { leads, companies, contacts, me, addMany, error } = useCrm();
  const { exact } = useMoney();
  const owner = me?.id ?? null;
  const [target, setTarget] = useState<Target>("leads");
  const [file, setFile] = useState<{ name: string; headings: Cell[]; rows: Cell[][] }>();
  const [columns, setColumns] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState("");

  const ready = leads && companies && contacts;
  const plan = useMemo(() => (file && ready ? planImport(target, file.rows, columns, { leads, companies, contacts }, owner) : undefined), [file, ready, target, columns, leads, companies, contacts, owner]);
  if (error) return <LoadError />;

  function pickTarget(next: Target) {
    setTarget(next);
    setDone("");
    if (file) setColumns(guessColumns(next, file.headings));
  }
  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = ""; // So choosing the same file again works.
    if (!chosen) return;
    setProblem("");
    setDone("");
    setFile(undefined);
    try {
      if (chosen.size > 10_000_000) throw new Error("That file is over 10 MB. Split it into smaller files.");
      const [headings, ...rows] = await readTable(chosen);
      if (!rows.length) throw new Error("That file has no rows under its headings.");
      setFile({ name: chosen.name, headings, rows });
      setColumns(guessColumns(target, headings));
    } catch (e) {
      setProblem(`Couldn’t read the file: ${(e as Error).message}`);
    }
  }
  async function run() {
    if (!plan) return;
    setBusy(true);
    setProblem("");
    try {
      if (target === "leads") await addMany("leads", plan.leads);
      if (plan.companies.length) await addMany("companies", plan.companies);
      if (target === "contacts") {
        const saved = await store().list("companies");
        await addMany("contacts", plan.contacts.map(({ company, ...c }) => ({ ...c, company_id: (company && saved.find((s) => sameName(s.name, company))?.id) || null })));
      }
      setDone(`Added ${count(plan[target].length, ...nouns[target])}.`);
      setFile(undefined);
    } catch (e) {
      setProblem(`The import stopped: ${(e as Error).message} Anything already added stays, and importing the file again skips it.`);
    }
    setBusy(false);
  }

  const fields = Object.entries(COLUMNS[target]);
  const adding = plan?.[target].length ?? 0;
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto grid max-w-6xl gap-5">
        <div><h1 className="text-2xl font-semibold">Import</h1><p className="text-muted">Add your existing customers from a spreadsheet. Imported leads are assigned to you. Nothing is saved until you confirm.</p></div>
        <section className="card grid gap-5 p-5 lg:p-6">
          <fieldset><legend className="font-semibold">What’s in the file?</legend>
            <div className="mt-2 flex flex-wrap gap-2">{(Object.keys(LABELS) as Target[]).map((t) => (
              <label key={t} className="cursor-pointer rounded-md border border-line px-4 py-2 font-medium transition-colors hover:bg-page has-checked:border-brand has-checked:bg-pick has-checked:text-brand has-focus-visible:outline-2">
                <input type="radio" name="target" checked={target === t} onChange={() => pickTarget(t)} className="sr-only" />{LABELS[t]}</label>))}</div>
          </fieldset>
          <label className="flex cursor-pointer items-center gap-4 rounded-lg border border-dashed border-muted p-5 transition-colors hover:bg-page has-focus-visible:outline-2">
            <FileSpreadsheet size={28} strokeWidth={1.5} className="shrink-0 text-brand" />
            <span><span className="block font-medium">{file ? file.name : "Choose a spreadsheet"}</span><span className="text-sm text-muted">{file ? `${count(file.rows.length, "row", "rows")}. Choose a different file` : ".xlsx or .csv, with headings in the first row"}</span></span>
            <input type="file" accept=".csv,.xlsx" onChange={pickFile} className="sr-only" />
          </label>
          {problem && <p role="alert" className="text-danger">{problem}</p>}
          {done && <p role="status" className="font-medium">{done} <Link href={`/${target}`} className="text-brand underline">See your {nouns[target][1]}</Link></p>}
        </section>

        {file && plan && <>
          <section className="card p-5 lg:p-6">
            <h2 className="font-semibold">Match your columns</h2>
            <div className="mt-3 grid gap-4 text-sm font-medium sm:grid-cols-2 lg:grid-cols-3">
              {fields.map(([key, { label }]) => (
                <label key={key}>{label}{key === "name" && " (required)"}
                  <select value={columns[key]} onChange={(e) => setColumns({ ...columns, [key]: Number(e.target.value) })} className="field">
                    <option value={-1}>Leave out</option>
                    {file.headings.map((h, i) => <option key={i} value={i}>{show(h) || `Column ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 p-5 lg:px-6">
              <div className="mr-auto"><h2 className="font-semibold">Check before you import</h2>
                <p className="text-muted">{count(adding, ...nouns[target])} to add, {plan.skipped.length} to skip{target === "contacts" && plan.companies.length > 0 && `. ${count(plan.companies.length, "new company", "new companies")} will be added too`}.{target === "leads" && " Dates like 03/04/2026 are read as 3 April."}</p></div>
              <button onClick={run} disabled={busy || !adding} className="btn btn-main">{busy ? "Importing…" : `Import ${count(adding, ...nouns[target])}`}</button>
            </div>
            {adding > 0 && <div className="overflow-x-auto border-t border-line"><table className="w-full whitespace-nowrap text-sm">
              <thead className="border-b border-line text-muted"><tr>{fields.map(([key, { label }]) => <th key={key} className="px-4 py-2 text-left font-medium">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{plan[target].slice(0, 5).map((r, i) => <tr key={i}>{fields.map(([key]) => <td key={key} className="px-4 py-2">{preview(key, (r as Record<string, unknown>)[key], exact)}</td>)}</tr>)}</tbody>
            </table>{adding > 5 && <p className="border-t border-line px-4 py-2 text-sm text-muted">And {count(adding - 5, "more row", "more rows")}</p>}</div>}
            {[["Skipped", plan.skipped], ["Added without a value", plan.warnings]].map(([title, list]) => {
              const items = list as { row: number; reason: string }[];
              return items.length > 0 && <div key={String(title)} className="border-t border-line p-5 text-sm lg:px-6"><h3 className="font-semibold">{String(title)}</h3>
                <ul className="mt-1 text-muted">{items.slice(0, 10).map((s, i) => <li key={i}>Row {s.row}: {s.reason}</li>)}{items.length > 10 && <li>And {items.length - 10} more</li>}</ul></div>;
            })}
          </section>
        </>}
      </div>
    </main>
  );
}
