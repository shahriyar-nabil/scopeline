"use client";

import { Lock, Send } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TICKET_STATUSES, ticketNumber, type Ticket, type TicketInput, type TicketStatus } from "@/lib/service";
import { PRIORITIES, type Priority } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { RecordForm, RecordPage, type Field } from "./record-page";
import { Avatar } from "./ui";

export const when = (at: string) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function NewTicket({ projectId }: { projectId?: string }) {
  const { tickets, projects, leads, members, me, save } = useCrm();
  const router = useRouter();
  const project = projects?.find((p) => p.id === projectId);
  const fields: Field[] = [
    { key: "title", label: "Subject", required: true },
    { key: "project_id", label: "Project", options: [["", "No project"], ...(projects ?? []).map((p): [string, string] => [p.id, p.name])] },
    { key: "customer", label: "Who asked?" },
    { key: "assignee_id", label: "Person", options: [["", "Unassigned"], ...(members ?? []).map((m): [string, string] => [m.id, m.name])] },
    { key: "priority", label: "Priority", options: Object.entries(PRIORITIES) },
    { key: "body", label: "Details", type: "textarea" },
  ];
  return (
    <RecordPage title="New ticket" back={{ href: "/tickets", label: "tickets" }} state={!tickets || !projects || !leads || !me ? "loading" : "ready"} subtitle="If the project has a client page, the client sees this ticket there.">
      <div className="mt-6"><RecordForm fields={fields} isNew addLabel="Add ticket" cancelHref={project ? `/projects/${project.id}` : "/tickets"}
        initial={{ title: "", project_id: project?.id ?? "", customer: leads?.find((l) => l.id === project?.lead_id)?.name ?? "", assignee_id: me?.id ?? "", priority: "normal", body: "" }}
        onSave={async (v) => {
          if (v.title.length > 200 || v.body.length > 4000) throw new Error("The subject or details are too long.");
          const saved = await save("tickets", undefined, { title: v.title, body: v.body, customer: v.customer, project_id: v.project_id || null, assignee_id: v.assignee_id || null, priority: v.priority as Priority, status: "open" });
          router.replace(`/tickets/${saved.id}`);
        }} /></div>
    </RecordPage>
  );
}

export function TicketPage({ id }: { id: string }) {
  const { tickets, replies, projects, members } = useCrm();
  const ticket = tickets?.find((t) => t.id === id);
  return (
    <RecordPage title={ticket?.title ?? ""} back={{ href: "/tickets", label: "tickets" }} state={!tickets || !replies || !projects || !members ? "loading" : ticket ? "ready" : "missing"}
      subtitle={ticket && `${ticketNumber(ticket.number)}, ${ticket.from_client ? "sent by the client" : "added by your team"} on ${when(ticket.created_at)}`}>
      {ticket && <Details ticket={ticket} />}
    </RecordPage>
  );
}

function Details({ ticket }: { ticket: Ticket }) {
  const { replies = [], projects = [], members = [], isAdmin, patch, save, remove } = useCrm();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState("");
  const project = projects.find((p) => p.id === ticket.project_id);
  const talk = replies.filter((r) => r.ticket_id === ticket.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const change = (values: Partial<TicketInput>) => { setProblem(""); patch("tickets", ticket.id, values).catch((e: Error) => setProblem(`That didn’t work: ${e.message}`)); };
  async function reply(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return setProblem("Write something first.");
    setBusy(true);
    setProblem("");
    try {
      await save("replies", undefined, { ticket_id: ticket.id, body: body.trim(), internal });
      setBody("");
    } catch (e) {
      setProblem(`That didn’t work: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  return (
    <div className="mt-6 grid items-start gap-5 xl:grid-cols-[1fr_20rem]">
      <section aria-label="Conversation" className="card min-w-0">
        <ol className="divide-y divide-line">
          <Message name={ticket.customer || (ticket.from_client ? "Client" : "Your team")} side={ticket.from_client ? "Client" : ""} at={ticket.created_at} body={ticket.body || "No details were added."} />
          {talk.map((r) => <Message key={r.id} name={r.author || (members.find((m) => m.id === r.member_id)?.name ?? "Someone who left")} side={r.author ? "Client" : ""} at={r.created_at} body={r.body} internal={r.internal} />)}
        </ol>
        <form onSubmit={reply} className="border-t border-line p-5 lg:p-6">
          <fieldset className="flex gap-1"><legend className="sr-only">Who can read it</legend>
            {[[false, "Answer the client"], [true, "Note for the team"]].map(([value, label]) => (
              <label key={String(value)} className="cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-page has-checked:bg-pick has-checked:text-brand has-focus-visible:outline-2">
                <input type="radio" name="internal" checked={internal === value} onChange={() => setInternal(value as boolean)} className="sr-only" />{label}</label>))}
          </fieldset>
          <textarea aria-label="Message" value={body} onChange={(e) => { setBody(e.target.value); setProblem(""); }} maxLength={4000} className="field mt-2 h-28 py-2" />
          <div className="mt-3 flex flex-wrap items-center gap-3"><button disabled={busy} className="btn btn-main">{internal ? <Lock size={16} /> : <Send size={16} />}{internal ? "Add note" : "Send answer"}</button>
            <p className="min-w-0 flex-1 text-sm text-muted">{internal ? "Only your team can read this." : project?.portal ? "The client reads this on their page. It isn’t emailed." : "This client has no page yet, so tell them yourself. You can turn one on in the project."}</p></div>
          {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}
        </form>
      </section>

      <div className="card">
        <div className="grid gap-4 p-5 text-sm font-medium">
          <label>Status<select value={ticket.status} onChange={(e) => change({ status: e.target.value as TicketStatus })} className="field">{Object.entries(TICKET_STATUSES).map(([k, { label }]) => <option key={k} value={k}>{label}</option>)}</select></label>
          <label>Person<select value={ticket.assignee_id ?? ""} onChange={(e) => change({ assignee_id: e.target.value || null })} className="field"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <label>Priority<select value={ticket.priority} onChange={(e) => change({ priority: e.target.value as Priority })} className="field">{Object.entries(PRIORITIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
          <label>Project<select value={ticket.project_id ?? ""} onChange={(e) => change({ project_id: e.target.value || null })} className="field"><option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        {(project || isAdmin) && <div className="grid gap-2 border-t border-line p-5">
          {project && <Link href={`/projects/${project.id}`} className="btn">Open project</Link>}
          {isAdmin && (confirming ? <div className="grid grid-cols-2 gap-2"><button onClick={() => setConfirming(false)} className="btn px-2">Keep it</button>
            <button onClick={() => remove("tickets", ticket.id).then(() => router.replace("/tickets"), (e: Error) => setProblem(`That didn’t work: ${e.message}`))} className="btn border-danger px-2 text-danger">Delete it</button></div>
            : <button onClick={() => setConfirming(true)} className="btn text-danger">Delete</button>)}
        </div>}
      </div>
    </div>
  );
}

/** One message in a ticket, here and on the client's page. */
export function Message({ name, side, at, body, internal }: { name: string; side: string; at: string; body: string; internal?: boolean }) {
  return (
    <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex gap-3 p-5 lg:px-6 ${internal ? "bg-pick" : ""}`}>
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium">{name}</span>{(side || internal) && <span className="text-sm text-muted">{internal ? "Note for the team" : side}</span>}<time dateTime={at} className="ml-auto text-sm text-muted">{when(at)}</time></p>
        <p className="mt-1 whitespace-pre-wrap break-words">{body}</p>
      </div>
    </motion.li>
  );
}
