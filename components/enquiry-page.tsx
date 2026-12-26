"use client";

import { useEffect, useState } from "react";
import { PROJECTS } from "@/lib/leads";
import type { Enquiry, EnquiryForm } from "@/lib/public";
import { store } from "@/lib/store";
import { Skeleton } from "./ui";

const BLANK: Enquiry = { name: "", company: "", email: "", phone: "", project: "other", message: "" };

export function EnquiryPage({ formKey }: { formKey: string }) {
  const [form, setForm] = useState<EnquiryForm | null>();
  const [draft, setDraft] = useState(BLANK);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => { store().enquiryForm(formKey).then(setForm, () => setForm(null)); }, [formKey]);

  const bind = (key: keyof Enquiry) => ({ className: "field", value: draft[key], onChange: (e: { target: { value: string } }) => { setDraft({ ...draft, [key]: e.target.value }); setProblem(""); } });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as Enquiry;
    if (!clean.name) return setProblem("Enter your name.");
    if (!clean.email && !clean.phone) return setProblem("Enter an email address or phone number, so we can reply.");
    setBusy(true);
    try {
      if (!trap) await store().sendEnquiry(formKey, clean); // Only a robot fills in the hidden field.
      setSent(true);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <main data-theme="light" className="min-h-dvh bg-page p-4 text-ink sm:py-10">
      <div className="mx-auto max-w-xl">
        {form === undefined ? <Skeleton className="h-96" />
          : !form ? <div className="card p-6"><h1 className="text-xl font-semibold">This form isn’t available</h1><p className="mt-1 text-muted">It may have been switched off. Please contact the business directly.</p></div>
          : sent ? <div role="status" className="card p-6"><h1 className="text-xl font-semibold">Thanks, we’ve got your enquiry</h1><p className="mt-1 text-muted">{form.business_name || "We"} will be in touch soon.{form.phone && ` If it’s urgent, call ${form.phone}.`}</p></div>
          : (
            <form onSubmit={submit} className="card">
              <div className="p-5 sm:p-6">
                <h1 className="text-xl font-semibold">{form.business_name ? `Contact ${form.business_name}` : "Get in touch"}</h1>
                <p className="mt-1 text-muted">Leave an email address or phone number and we’ll reply.</p>
                <div className="mt-5 grid gap-5 text-sm font-medium sm:grid-cols-2">
                  <label>Name<input {...bind("name")} autoComplete="name" maxLength={120} required /></label>
                  <label>Company<input {...bind("company")} autoComplete="organization" maxLength={120} /></label>
                  <label>Email<input {...bind("email")} type="email" autoComplete="email" maxLength={254} /></label>
                  <label>Phone<input {...bind("phone")} type="tel" autoComplete="tel" maxLength={40} /></label>
                  <label className="sm:col-span-2">What do you need?<select {...bind("project")}>{Object.entries(PROJECTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
                  <label className="sm:col-span-2">Tell us about the project<textarea {...bind("message")} maxLength={4000} className="field h-28 py-2" /></label>
                </div>
                <label aria-hidden className="absolute -left-[9999px]">Leave this empty<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4 sm:px-6"><button disabled={busy} className="btn btn-main">Send enquiry</button><p role="alert" className="text-sm text-danger">{problem}</p></div>
            </form>
          )}
      </div>
    </main>
  );
}
