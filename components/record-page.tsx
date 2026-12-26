"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { useCrm } from "./crm-provider";
import { LoadError, Skeleton } from "./ui";

export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "date" | "time" | "textarea";
  options?: [value: string, label: string][];
  required?: boolean;
};
type Values = Record<string, string>;

type FormProps = {
  fields: Field[];
  initial: Values;
  isNew: boolean;
  addLabel: string;
  cancelHref: string;
  onSave: (values: Values) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
  /** Shown in place of the delete button when the record can't be deleted. */
  keepReason?: string;
};

/** The frame around a page that adds or edits one record. */
export function RecordPage({ title, subtitle, state, back, children }: {
  title: string; subtitle?: React.ReactNode; state: "loading" | "missing" | "ready"; back: { href: string; label: string }; children: React.ReactNode;
}) {
  const { error } = useCrm();
  if (error) return <LoadError />;
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto max-w-6xl">
        {state === "loading" ? <div role="status" aria-label="Loading"><Skeleton className="h-9 w-64" /><Skeleton className="mt-6 h-80" /></div>
          : state === "missing" ? <motion.div key="missing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}><h1 className="text-2xl font-semibold">This record no longer exists</h1><Link href={back.href} className="btn mt-4">Back to {back.label}</Link></motion.div>
          : <><h1 className="break-words text-2xl font-semibold">{title}</h1><div className="text-muted empty:hidden">{subtitle}</div>{children}</>}
      </motion.div>
    </main>
  );
}

export function RecordForm({ fields, initial, isNew, addLabel, cancelHref, onSave, onDelete, keepReason }: FormProps) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus(done);
    } catch (e) {
      setStatus(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
    const missing = fields.find((f) => f.required && !clean[f.key]);
    if (missing) return setStatus(`Fill in: ${missing.label.toLowerCase()}.`);
    run(() => onSave(clean), "Saved.");
  }

  return (
    <form onSubmit={submit} className="card">
      <fieldset disabled={busy} className="grid gap-5 p-5 text-sm font-medium sm:grid-cols-2 lg:p-6">
        {fields.map(({ key, label, type = "text", options, required }) => {
          const props = {
            className: `field ${type === "textarea" ? "h-28 py-2" : ""}`, value: values[key], required,
            onChange: (e: { target: { value: string } }) => { setValues({ ...values, [key]: e.target.value }); setStatus(""); },
          };
          return (
            <label key={key} className={type === "textarea" ? "sm:col-span-2" : ""}>{label}
              {options ? <select {...props}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
                : type === "textarea" ? <textarea {...props} /> : <input type={type} {...props} />}
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 lg:px-6">
        <button disabled={busy} className="btn btn-main">{isNew ? addLabel : "Save changes"}</button>
        {isNew && <Link href={cancelHref} className="btn">Cancel</Link>}
        <p role="status" className="text-sm">{status}</p>
        {onDelete && (
          <div className="ml-auto flex gap-2">
            {confirming ? <>
              <button type="button" onClick={() => setConfirming(false)} className="btn">Keep it</button>
              <button type="button" disabled={busy} onClick={() => run(onDelete, "")} className="btn border-danger text-danger">Delete for good</button>
            </> : <button type="button" onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>}
          </div>
        )}
        {keepReason && <p className="text-sm text-muted sm:ml-auto">{keepReason}</p>}
      </div>
    </form>
  );
}

/** A titled card beside the form, listing linked records. */
export function RelatedCard({ title, empty, children }: { title: string; empty?: string; children?: React.ReactNode }) {
  return <section className="card p-5"><h2 className="font-semibold">{title}</h2>{empty ? <p className="mt-1 text-muted">{empty}</p> : children}</section>;
}

export const relatedRow = "-mx-2 flex items-center justify-between gap-3 rounded-md p-2 transition-colors hover:bg-page";
