"use client";

import { useRouter } from "next/navigation";
import { useCrm } from "./crm-provider";
import { LeadForm } from "./lead-form";
import { RecordPage } from "./record-page";

export function NewLead() {
  const { leads, me, save } = useCrm();
  const router = useRouter();
  return (
    <RecordPage title="New lead" subtitle="Only the name is required. You can fill in the rest later." state={leads && me ? "ready" : "loading"} back={{ href: "/leads", label: "leads" }}>
      <div className="mt-6 max-w-3xl">
        <LeadForm onSave={async (input) => router.replace(`/leads?id=${(await save("leads", undefined, input)).id}`)} />
      </div>
    </RecordPage>
  );
}
