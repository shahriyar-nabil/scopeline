"use client";

import { Mail, Phone } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCrm } from "./crm-provider";
import { cell, ListPage, rowMotion } from "./list-page";
import { Avatar } from "./ui";

export function ContactsView() {
  const { contacts, companies = [] } = useCrm();
  const router = useRouter();
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = (contacts ?? [])
    .map((c) => ({ ...c, company: companies.find((co) => co.id === c.company_id) }))
    .filter((c) => !q || [c.name, c.role, c.email, c.phone, c.company?.name ?? ""].some((text) => text.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const action = "grid size-9 place-items-center rounded-md text-muted transition hover:bg-pick hover:text-brand";

  return (
      <ListPage title="Contacts" addLabel="Add contact" addHref="/contacts/new" query={query} onQuery={setQuery} loading={!contacts}
        summary={`${shown.length} ${shown.length === 1 ? "person" : "people"}`}
        empty={shown.length ? undefined : contacts?.length ? "No contacts match that search." : "No contacts yet. Add the first person you deal with."}>
        <table className="w-full">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th className={`${cell} font-medium`}>Name</th><th className={`${cell} font-medium max-md:hidden`}>Company</th>
              <th className={`${cell} font-medium max-lg:hidden`}>Email</th><th className={`${cell} font-medium max-lg:hidden`}>Phone</th><th className={cell}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((c, i) => (
              <motion.tr key={c.id} {...rowMotion(i)} onClick={() => router.push(`/contacts/${c.id}`)} className="cursor-pointer transition-colors hover:bg-page">
                <td className={cell}>
                  <div className="flex items-center gap-3"><Avatar name={c.name} />
                    <div><Link href={`/contacts/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{c.name}</Link>
                      <span className="block text-sm text-muted">{c.role}<span className="md:hidden">{c.role && c.company && ", "}{c.company?.name}</span></span></div>
                  </div>
                </td>
                <td className={`${cell} max-md:hidden`}>{c.company && <Link href={`/companies/${c.company.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{c.company.name}</Link>}</td>
                <td className={`${cell} max-lg:hidden`}>{c.email}</td><td className={`${cell} tabular-nums max-lg:hidden`}>{c.phone}</td>
                <td className={cell} onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end">
                    {c.email && <a href={`mailto:${encodeURIComponent(c.email)}`} aria-label={`Email ${c.name}`} className={action}><Mail size={17} strokeWidth={1.75} /></a>}
                    {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${c.name}`} className={action}><Phone size={17} strokeWidth={1.75} /></a>}
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </ListPage>
  );
}
