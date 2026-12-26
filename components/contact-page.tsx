"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ContactInput } from "@/lib/records";
import { useCrm } from "./crm-provider";
import { RecordForm, RecordPage, RelatedCard, relatedRow, type Field } from "./record-page";

export function ContactPage({ id }: { id: string }) {
  const { contacts, companies, save, remove, isAdmin } = useCrm();
  const router = useRouter();
  const isNew = id === "new";
  const contact = contacts?.find((c) => c.id === id);
  const company = companies?.find((c) => c.id === contact?.company_id);
  const byName = [...(companies ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const fields: Field[] = [
    { key: "name", label: "Name", required: true },
    { key: "role", label: "Role" },
    { key: "company_id", label: "Company", options: [["", "No company"], ...byName.map((c): [string, string] => [c.id, c.name])] },
    { key: "email", label: "Email", type: "email" },
    { key: "phone", label: "Phone", type: "tel" },
  ];

  return (
    <RecordPage title={contact?.name ?? "New contact"} subtitle={contact?.role} back={{ href: "/contacts", label: "contacts" }}
      state={!contacts || !companies ? "loading" : contact || isNew ? "ready" : "missing"}>
      <div className={`mt-6 grid items-start gap-5 ${contact ? "xl:grid-cols-[1fr_22rem]" : "max-w-3xl"}`}>
        <RecordForm fields={fields} isNew={isNew} addLabel="Add contact" cancelHref="/contacts"
          initial={Object.fromEntries(fields.map((f) => [f.key, contact?.[f.key as keyof ContactInput] ?? ""]))}
          onSave={async (values) => {
            const saved = await save("contacts", contact?.id, { ...(values as Omit<ContactInput, "company_id">), company_id: values.company_id || null });
            if (isNew) router.replace(`/contacts/${saved.id}`);
          }}
          onDelete={contact && isAdmin ? (async () => { await remove("contacts", contact.id); router.replace("/contacts"); }) : undefined} />
        {contact && (
          <RelatedCard title="Company" empty={company ? undefined : "Not linked to a company."}>
            {company && <Link href={`/companies/${company.id}`} className={`mt-2 ${relatedRow}`}><span>{company.name}<span className="block text-sm text-muted">{[company.industry, company.city].filter(Boolean).join(", ")}</span></span></Link>}
          </RelatedCard>
        )}
      </div>
    </RecordPage>
  );
}
