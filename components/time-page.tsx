"use client";

import { useRouter } from "next/navigation";
import { readTime, showTime } from "@/lib/service";
import { useCrm } from "./crm-provider";
import { RecordForm, RecordPage, type Field } from "./record-page";
import { TIME_HELP } from "./time-view";

export function TimePage({ id }: { id: string }) {
  const { times, projects, members, me, isAdmin, save, remove } = useCrm();
  const router = useRouter();
  const entry = times?.find((t) => t.id === id);
  const allowed = entry && (isAdmin || entry.member_id === me?.id);
  const fields: Field[] = [
    { key: "note", label: "What was it?" },
    { key: "project_id", label: "Project", options: [["", "No project"], ...(projects ?? []).map((p): [string, string] => [p.id, p.name])] },
    { key: "date", label: "Date", type: "date", required: true },
    { key: "time", label: "Time", required: true },
  ];
  return (
    <RecordPage title="Time entry" back={{ href: "/time", label: "time" }} state={!times || !projects || !me ? "loading" : entry ? "ready" : "missing"}
      subtitle={entry && `Logged by ${members?.find((m) => m.id === entry.member_id)?.name ?? "someone who left"}`}>
      <div className="mt-6">
        {entry && allowed ? <RecordForm fields={fields} isNew={false} addLabel="" cancelHref="/time" initial={{ note: entry.note, project_id: entry.project_id ?? "", date: entry.date, time: showTime(entry.minutes) }}
          onSave={async (v) => {
            const minutes = readTime(v.time);
            if (!minutes) throw new Error(TIME_HELP);
            await save("times", entry.id, { note: v.note, project_id: v.project_id || null, date: v.date, minutes });
          }}
          onDelete={async () => { await remove("times", entry.id); router.replace("/time"); }} />
          : <p className="card p-5">Only the person who logged this, or an admin, can change it.</p>}
      </div>
    </RecordPage>
  );
}
