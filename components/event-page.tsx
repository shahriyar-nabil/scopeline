"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { EVENT_KINDS, type EventKind } from "@/lib/records";
import { useCrm, useMoney } from "./crm-provider";
import { RecordForm, RecordPage, RelatedCard, relatedRow, type Field } from "./record-page";
import { StageTag } from "./ui";

export function EventPage({ id, date }: { id: string; date: string }) {
  const { events, leads, save, remove } = useCrm();
  const { whole: money } = useMoney();
  const router = useRouter();
  const isNew = id === "new";
  const event = events?.find((e) => e.id === id);
  const lead = leads?.find((l) => l.id === event?.lead_id);
  const byName = [...(leads ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const fields: Field[] = [
    { key: "title", label: "Title", required: true },
    { key: "kind", label: "Type", options: Object.entries(EVENT_KINDS) },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "time", label: "Time", type: "time" },
    { key: "lead_id", label: "Lead", options: [["", "No lead"], ...byName.map((l): [string, string] => [l.id, l.name])] },
    { key: "notes", label: "Notes", type: "textarea" },
  ];

  return (
    <RecordPage title={event?.title ?? "New event"} back={{ href: "/calendar", label: "the calendar" }}
      state={!events || !leads ? "loading" : event || isNew ? "ready" : "missing"}
      subtitle={event && new Date(`${event.date}T00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}>
      <div className={`mt-6 grid items-start gap-5 ${event ? "xl:grid-cols-[1fr_22rem]" : "max-w-3xl"}`}>
        <RecordForm fields={fields} isNew={isNew} addLabel="Add event" cancelHref={`/calendar?date=${date}`}
          initial={{ title: event?.title ?? "", kind: event?.kind ?? "call", date: event?.date ?? date, time: event?.time?.slice(0, 5) ?? "", lead_id: event?.lead_id ?? "", notes: event?.notes ?? "" }}
          onSave={async (v) => {
            await save("events", event?.id, { title: v.title, kind: v.kind as EventKind, date: v.date, time: v.time || null, notes: v.notes, lead_id: v.lead_id || null });
            if (isNew) router.replace(`/calendar?date=${v.date}`);
          }}
          onDelete={event && (async () => { await remove("events", event.id); router.replace(`/calendar?date=${event.date}`); })} />
        {event && (
          <RelatedCard title="Lead" empty={lead ? undefined : "Not linked to a lead."}>
            {lead && <Link href={`/leads?id=${lead.id}`} className={`mt-2 ${relatedRow}`}><span>{lead.name}<span className="block"><StageTag stage={lead.stage} /></span></span><span className="tabular-nums">{money(lead.value)}</span></Link>}
          </RelatedCard>
        )}
      </div>
    </RecordPage>
  );
}
