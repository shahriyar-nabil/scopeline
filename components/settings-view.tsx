"use client";

import { useState } from "react";
import { CURRENCIES } from "@/lib/money";
import type { Member, Settings } from "@/lib/records";
import { store } from "@/lib/store";
import { demoMode } from "@/lib/supabase";
import { CopyButton } from "./copy-button";
import { useCrm } from "./crm-provider";
import { LoadError, Skeleton } from "./ui";

export function SettingsView() {
  const { me, settings, error } = useCrm();
  if (error) return <LoadError />;
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-5 text-2xl font-semibold">Settings</h1>
        <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        {me && settings ? <><Company key={`company-${me.id}`} saved={settings} /><You key={me.id} me={me} /></> : <Skeleton className="h-96" />}
      </div></div>
    </main>
  );
}

/** Runs one save at a time and says how it went. */
function useSave() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus("Saved.");
    } catch (e) {
      setStatus(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  return { busy, status, setStatus, run };
}

function You({ me }: { me: Member }) {
  const { reloadTeam } = useCrm();
  const [name, setName] = useState(me.name);
  const [reminders, setReminders] = useState(me.reminders);
  const { busy, status, setStatus, run } = useSave();
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setStatus("Enter your name.");
    run(async () => { await store().updateMember(me.id, { name: name.trim(), reminders }); await reloadTeam(); });
  }
  return (
    <form onSubmit={submit} aria-label="You" className="card">
      <div className="p-5 lg:p-6"><h2 className="font-semibold">You</h2>
        <div className="mt-4 grid gap-5 text-sm font-medium sm:grid-cols-2 xl:grid-cols-1">
          <label>Your name<input value={name} onChange={(e) => { setName(e.target.value); setStatus(""); }} maxLength={120} required className="field" /></label>
          <label>Login email<input value={me.email} disabled className="field" /></label></div>
        <label className="mt-5 flex gap-3"><input type="checkbox" checked={reminders} disabled={demoMode} onChange={(e) => { setReminders(e.target.checked); setStatus(""); }} className="mt-1 size-4 accent-brand" />
          <span>Email me each morning if any of my follow-ups are overdue<span className="block text-sm text-muted">{demoMode ? "Available once Supabase is connected. The demo can’t send email." : me.role === "admin" ? "Admins also hear about leads nobody looks after." : "Sent to your login email."}</span></span></label></div>
      <div className="flex items-center gap-3 border-t border-line px-5 py-4 lg:px-6"><button disabled={busy} className="btn btn-main">Save</button><p role="status" className="text-sm">{status}</p></div>
    </form>
  );
}

function Company({ saved }: { saved: Settings }) {
  const { isAdmin, saveSettings } = useCrm();
  const [draft, setDraft] = useState({ ...saved, tax_rate: String(saved.tax_rate) });
  const { busy, status, setStatus, run } = useSave();
  const change = (values: Partial<typeof draft>) => { setDraft({ ...draft, ...values }); setStatus(""); };
  const bind = (key: Exclude<keyof typeof draft, "enquiry_form">) => ({ className: "field", value: draft[key], onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }) });
  const link = typeof location === "undefined" ? "" : `${location.origin}/enquire/${saved.form_key}`;
  const embed = `<iframe src="${link}" title="Enquiry form" style="width:100%;height:860px;border:0"></iframe>`;

  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveSettings({ ...draft, tax_name: draft.tax_name.trim() || "Tax", tax_rate: Number(draft.tax_rate) || 0 })); }} aria-label="Company" className="card">
      <fieldset disabled={!isAdmin}>
        <section className="p-5 lg:p-6"><h2 className="font-semibold">Company</h2><p className="text-muted">{isAdmin ? "Shown on your proposals and enquiry form." : "Only admins can change these."}</p>
          <div className="mt-4 grid gap-5 text-sm font-medium sm:grid-cols-2">
            <label>Company name<input {...bind("business_name")} /></label><label>Phone<input {...bind("phone")} type="tel" /></label>
            <label className="sm:col-span-2">Email<input {...bind("email")} type="email" /></label>
            <label className="sm:col-span-2">Address<textarea {...bind("address")} className="field h-24 py-2" /></label>
          </div></section>
        <section className="border-t border-line p-5 lg:p-6"><h2 className="font-semibold">Currency and tax</h2>
          <p className="text-muted">New proposals start with these. Ones you’ve already made keep their own.</p>
          <div className="mt-4 grid gap-5 text-sm font-medium sm:grid-cols-2">
            <label>Currency<select {...bind("currency")}>{Object.entries(CURRENCIES).map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}</select></label>
            <label>Tax rate (%)<input {...bind("tax_rate")} type="number" min="0" max="100" step="0.01" /></label>
            <label>What the tax is called<input {...bind("tax_name")} placeholder="VAT, GST or Sales tax" maxLength={30} /></label>
            <label>Tax number<input {...bind("tax_number")} /></label>
          </div>
          {draft.currency !== saved.currency && <p className="mt-4 text-sm">Lead values won’t be converted. A lead worth 1,000 {saved.currency} will show as 1,000 {draft.currency}.</p>}</section>
        <section className="border-t border-line p-5 lg:p-6"><h2 className="font-semibold">Website enquiry form</h2>
          <label className="mt-3 flex gap-3"><input type="checkbox" checked={draft.enquiry_form} onChange={(e) => change({ enquiry_form: e.target.checked })} className="mt-1 size-4 accent-brand" />
            <span>Take enquiries from our website<span className="block text-sm text-muted">Each one becomes an unassigned lead to follow up the same day.</span></span></label>
          {isAdmin && draft.enquiry_form && !saved.enquiry_form && <p className="mt-3 text-sm text-muted">Save changes to get your link.</p>}
          {isAdmin && draft.enquiry_form && saved.enquiry_form && <div className="mt-4 grid gap-4 text-sm font-medium">
            <div><label>Link to share<input readOnly value={link} onFocus={(e) => e.target.select()} className="field" /></label>
              <div className="mt-2 flex flex-wrap gap-2"><CopyButton text={link} label="Copy link" /><a href={link} target="_blank" rel="noreferrer" className="btn px-3">Open form</a></div></div>
            <div><label>Code to show the form on your website<textarea readOnly value={embed} onFocus={(e) => e.target.select()} className="field h-20 py-2 font-mono text-xs" /></label>
              <div className="mt-2"><CopyButton text={embed} label="Copy code" /></div></div>
          </div>}</section>
      </fieldset>
      {isAdmin && <div className="flex items-center gap-3 border-t border-line px-5 py-4 lg:px-6"><button disabled={busy} className="btn btn-main">Save changes</button><p role="status" className="text-sm">{status}</p></div>}
    </form>
  );
}
