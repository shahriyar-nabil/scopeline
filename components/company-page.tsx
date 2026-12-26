"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { sameName, websiteUrl, type CompanyInput } from "@/lib/records";
import { PROJECT_STATUSES } from "@/lib/work";
import { useCrm, useMoney } from "./crm-provider";
import { RecordForm, RecordPage, RelatedCard, relatedRow, type Field } from "./record-page";
import { StageTag, Tag } from "./ui";

const FIELDS: Field[] = [
  { key: "name", label: "Company name", required: true },
  { key: "industry", label: "Industry" },
  { key: "website", label: "Website" },
  { key: "phone", label: "Phone", type: "tel" },
  { key: "city", label: "City" },
];

export function CompanyPage({ id }: { id: string }) {
  const { companies, contacts = [], leads = [], projects = [], save, remove, isAdmin } = useCrm();
  const { whole: money } = useMoney();
  const router = useRouter();
  const isNew = id === "new";
  const company = companies?.find((c) => c.id === id);
  const deals = company ? leads.filter((l) => sameName(l.company, company.name)) : [];
  const work = company ? projects.filter((p) => sameName(p.company, company.name)) : [];
  const people = company ? contacts.filter((p) => p.company_id === company.id) : [];
  const site = company && websiteUrl(company.website);

  return (
    <RecordPage title={company?.name ?? "New company"} back={{ href: "/companies", label: "companies" }}
      state={!companies ? "loading" : company || isNew ? "ready" : "missing"}
      subtitle={site ? <a href={site} target="_blank" rel="noreferrer" className="text-brand hover:underline">{company.website}</a> : isNew && "You can add its contacts and deals afterwards."}>
      <div className={`mt-6 grid items-start gap-5 ${company ? "xl:grid-cols-[1fr_22rem]" : "max-w-3xl"}`}>
        <RecordForm fields={FIELDS} isNew={isNew} addLabel="Add company" cancelHref="/companies"
          initial={Object.fromEntries(FIELDS.map((f) => [f.key, company?.[f.key as keyof CompanyInput] ?? ""]))}
          onSave={async (values) => {
            const saved = await save("companies", company?.id, values as CompanyInput);
            if (isNew) router.replace(`/companies/${saved.id}`);
          }}
          onDelete={company && isAdmin && !deals.length ? async () => { await remove("companies", company.id); router.replace("/companies"); } : undefined}
          keepReason={isAdmin && deals.length ? "Has deals, so it can’t be deleted." : undefined} />
        {company && (
          <div className="grid gap-5">
            <RelatedCard title="Deals" empty={deals.length ? undefined : "No deals yet."}>
              <ul className="mt-2">{deals.map((l) => (
                <li key={l.id}><Link href={`/leads?id=${l.id}`} className={relatedRow}><span>{l.name}<span className="block"><StageTag stage={l.stage} /></span></span><span className="tabular-nums">{money(l.value)}</span></Link></li>))}</ul>
            </RelatedCard>
            {work.length > 0 && <RelatedCard title="Projects">
              <ul className="mt-2">{work.map((p) => (
                <li key={p.id}><Link href={`/projects/${p.id}`} className={relatedRow}><span>{p.name}<span className="block"><Tag {...PROJECT_STATUSES[p.status]} /></span></span></Link></li>))}</ul>
            </RelatedCard>}
            <RelatedCard title="Contacts" empty={people.length ? undefined : "No contacts yet."}>
              <ul className="mt-2">{people.map((p) => (
                <li key={p.id}><Link href={`/contacts/${p.id}`} className={relatedRow}><span>{p.name}<span className="block text-sm text-muted">{p.role}</span></span></Link></li>))}</ul>
            </RelatedCard>
          </div>
        )}
      </div>
    </RecordPage>
  );
}
