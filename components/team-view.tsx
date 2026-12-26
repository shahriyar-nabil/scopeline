"use client";

import { useEffect, useState } from "react";
import { isClosed } from "@/lib/leads";
import { looksLikeEmail } from "@/lib/public";
import { ROLES, type Invite, type Role } from "@/lib/records";
import { demoSwitch, store } from "@/lib/store";
import { demoMode } from "@/lib/supabase";
import { CopyButton } from "./copy-button";
import { useCrm } from "./crm-provider";
import { Avatar, LoadError, Skeleton } from "./ui";

export function TeamView() {
  const { me, members, leads = [], isAdmin, error, reloadTeam } = useCrm();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [removing, setRemoving] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [inviteStatus, setInviteStatus] = useState("");
  useEffect(() => { if (isAdmin) store().invites().then((all) => setInvites([...all]), (e: Error) => setInviteStatus(`Couldn’t load invites: ${e.message}`)); }, [isAdmin]);
  if (error) return <LoadError />;

  async function run(show: (text: string) => void, action: () => Promise<unknown>, done: string) {
    setBusy(true);
    show("");
    try {
      await action();
      show(done);
    } catch (e) {
      show(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  const refreshInvites = async () => setInvites([...(await store().invites())]);
  function invite(e: React.FormEvent) {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!looksLikeEmail(address)) return setInviteStatus("Enter a full email address.");
    if (members?.some((m) => m.email.toLowerCase() === address)) return setInviteStatus("That person is already on the team.");
    run(setInviteStatus, async () => { await store().invite(address, role); await refreshInvites(); setEmail(""); }, `${address} can now join. Send them the sign-up link.`);
  }
  const signUp = typeof location === "undefined" ? "" : `${location.origin}/login?signup=1`;

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
      <div className="mx-auto grid max-w-6xl gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto max-w-2xl"><h1 className="text-2xl font-semibold">Team</h1><p className="text-muted">Everyone sees the same leads and proposals. Only admins can delete records, change company settings and manage the team.</p></div>
          {demoMode && me && members && <label className="grid text-sm font-medium">View the demo as<select value={me.id} onChange={(e) => { demoSwitch(e.target.value); reloadTeam(); setStatus(""); }} className="field w-56">{members.map((m) => <option key={m.id} value={m.id}>{m.name} ({ROLES[m.role].toLowerCase()})</option>)}</select></label>}
        </div>
        {!members || !me ? <Skeleton className="h-64" /> : (
          <section aria-label="People" className="card">
            <ul className="divide-y divide-line">{members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 p-4 lg:px-6">
                <Avatar name={m.name} />
                <div className="min-w-0 flex-1 basis-48"><p className="truncate font-semibold">{m.name}{m.id === me.id && <span className="font-normal text-muted"> (you)</span>}</p><p className="truncate text-sm text-muted">{m.email}</p></div>
                <p className="w-28 text-sm text-muted">{leads.filter((l) => l.owner_id === m.id && !isClosed(l)).length} open leads</p>
                {!isAdmin ? <p className="w-24">{ROLES[m.role]}</p> : removing === m.id ? <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm">Their leads become unassigned.</span>
                  <button disabled={busy} onClick={() => run(setStatus, async () => { await store().removeMember(m.id); setRemoving(undefined); await reloadTeam(); }, `${m.name} no longer has access.`)} className="btn border-danger text-danger">Remove {m.name.split(" ")[0]}</button>
                  <button onClick={() => setRemoving(undefined)} className="btn">Keep</button></div>
                  : <div className="flex gap-2 sm:w-56">
                    <select aria-label={`Role of ${m.name}`} disabled={busy} value={m.role} onChange={(e) => run(setStatus, async () => { await store().updateMember(m.id, { role: e.target.value as Role }); await reloadTeam(); }, "Role changed.")} className="field mt-0 w-28">{Object.entries(ROLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
                    {m.id !== me.id && <button aria-label={`Remove ${m.name}`} onClick={() => { setRemoving(m.id); setStatus(""); }} className="btn text-danger">Remove</button>}
                  </div>}
              </li>))}</ul>
            <p role="status" className="border-t border-line px-4 py-3 text-sm empty:hidden lg:px-6">{status}</p>
          </section>
        )}
        {isAdmin && (
          <section className="card p-5 lg:p-6">
            <h2 className="font-semibold">Invite someone</h2>
            <p className="text-muted">Only people you invite can join. They sign up with the same email address.{demoMode && " The demo has no accounts, so invites here are just for show."}</p>
            <form onSubmit={invite} noValidate className="mt-4 flex flex-wrap items-end gap-3 text-sm font-medium">
              <label className="min-w-56 flex-1 sm:max-w-sm">Email<input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setInviteStatus(""); }} className="field" /></label>
              <label className="grid">Role<select value={role} onChange={(e) => setRole(e.target.value as Role)} className="field w-28">{Object.entries(ROLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <button disabled={busy} className="btn btn-main">Invite</button>
            </form>
            <p role="status" className="mt-3 text-sm empty:hidden">{inviteStatus}</p>
            {invites.length > 0 && <>
              <h3 className="mt-6 font-semibold">Waiting to join</h3>
              <ul className="mt-1 divide-y divide-line">{invites.map((i) => (
                <li key={i.email} className="flex flex-wrap items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate">{i.email}<span className="text-muted">, {ROLES[i.role].toLowerCase()}</span></span>
                  <button disabled={busy} onClick={() => run(setInviteStatus, async () => { await store().cancelInvite(i.email); await refreshInvites(); }, "Invite cancelled.")} className="btn">Cancel invite</button></li>))}</ul>
              <div className="mt-3"><CopyButton text={signUp} label="Copy sign-up link" /></div>
            </>}
          </section>
        )}
      </div>
    </main>
  );
}
