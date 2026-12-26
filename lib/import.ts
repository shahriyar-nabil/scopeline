import { PROJECTS, SOURCES, STAGES, type LeadInput, type Project, type Source, type Stage } from "./leads";
import { CURRENCIES } from "./money";
import { sameName, type Company, type CompanyInput, type Contact, type ContactInput } from "./records";
import type { Lead } from "./leads";

export type Cell = string | number | boolean | Date | null | undefined;
export type Target = "leads" | "companies" | "contacts";

/** The columns each kind of record accepts, with other headings people use for them. */
export const COLUMNS: Record<Target, Record<string, { label: string; also: string[] }>> = {
  leads: {
    name: { label: "Name", also: ["full name", "contact", "contact name", "customer", "customer name", "lead"] },
    company: { label: "Company", also: ["company name", "organisation", "organization", "business", "account"] },
    email: { label: "Email", also: ["email address", "e-mail"] },
    phone: { label: "Phone", also: ["phone number", "telephone", "tel", "mobile"] },
    city: { label: "City", also: ["town", "location"] },
    project: { label: "Project", also: ["project type", "service", "type"] },
    source: { label: "Source", also: ["lead source", "channel"] },
    stage: { label: "Stage", also: ["status"] },
    value: { label: "Value", also: ["estimated value", "estimate", "amount", "deal value", "price"] },
    follow_up: { label: "Next follow-up", also: ["follow up", "follow-up", "follow_up", "follow up date", "next contact"] },
  },
  companies: {
    name: { label: "Company name", also: ["name", "company", "organisation", "organization", "business", "account"] },
    industry: { label: "Industry", also: ["sector", "type"] },
    website: { label: "Website", also: ["url", "web", "site"] },
    phone: { label: "Phone", also: ["phone number", "telephone", "tel"] },
    city: { label: "City", also: ["town", "location"] },
  },
  contacts: {
    name: { label: "Name", also: ["full name", "contact", "contact name"] },
    role: { label: "Role", also: ["job title", "title", "position"] },
    company: { label: "Company", also: ["company name", "organisation", "organization", "business", "account"] },
    email: { label: "Email", also: ["email address", "e-mail"] },
    phone: { label: "Phone", also: ["phone number", "telephone", "tel", "mobile"] },
  },
};

/** Reads a .csv or .xlsx file into rows, dropping blank ones. */
export async function readTable(file: File): Promise<Cell[][]> {
  let rows: Cell[][];
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    rows = (await readSheet(file)) as Cell[][];
  } else if (/\.csv$/i.test(file.name)) {
    const { default: Papa } = await import("papaparse");
    rows = Papa.parse<string[]>((await file.text()).replace(/^\ufeff/, "")).data;
  } else throw new Error("Choose a .csv or .xlsx file. Older .xls files can be saved as .xlsx in Excel.");
  return rows.filter((row) => row.some((c) => text(c)));
}

/** Matches headings to fields. The result maps each field to a column number. */
export function guessColumns(target: Target, headings: Cell[]) {
  const names = headings.map((h) => text(h).toLowerCase());
  const used = new Set<number>();
  return Object.fromEntries(Object.entries(COLUMNS[target]).map(([key, { label, also }]) => {
    const i = names.findIndex((n, c) => !used.has(c) && [key, label.toLowerCase(), ...also].includes(n));
    if (i >= 0) used.add(i);
    return [key, i];
  })) as Record<string, number>;
}

const pad = (n: number) => String(n).padStart(2, "0");
const text = (c: Cell) => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? "").trim()).replace(/^'(?=[=+\-@])/, "");

/** "AED 1,200", "1200 usd" and "£1,200" are all just amounts. */
const CURRENCY = new RegExp(`${Object.keys(CURRENCIES).join("|")}|\\p{Sc}`, "giu");

function toNumber(c: Cell) {
  if (typeof c === "number") return c;
  const s = text(c).replace(CURRENCY, "").replace(/[,\s]/g, "");
  return s === "" ? 0 : Number(s);
}

/** Accepts 2026-12-31 and 31/12/2026 (day first). Returns undefined if it isn't a real date. */
export function toDate(c: Cell): string | null | undefined {
  const s = text(c);
  if (!s) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), uk = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : uk ? [+uk[3], +uk[2], +uk[1]] : [0, 0, 0];
  const date = new Date(Date.UTC(y, m - 1, d));
  return y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : undefined;
}

function toOption<K extends string>(c: Cell, options: Record<K, string>): K | undefined {
  const s = text(c).toLowerCase();
  return (Object.keys(options) as K[]).find((k) => k === s || options[k].toLowerCase() === s);
}

export type Plan = {
  leads: LeadInput[];
  companies: CompanyInput[];
  /** Contacts name their company, because it may not exist until the import runs. */
  contacts: (Omit<ContactInput, "company_id"> & { company: string })[];
  skipped: { row: number; reason: string }[];
  /** Rows that will be added, but with a value we couldn't read left at its default. */
  warnings: { row: number; reason: string }[];
};

type Existing = { leads: Lead[]; companies: Company[]; contacts: Contact[] };

/** Works out what an import would add, without adding it. */
export function planImport(target: Target, rows: Cell[][], columns: Record<string, number>, existing: Existing, owner_id: string | null): Plan {
  const plan: Plan = { leads: [], companies: [], contacts: [], skipped: [], warnings: [] };
  const norm = (s: string) => s.trim().toLowerCase();
  // The same email, or the same name at the same company, counts as the same person.
  const personKeys = (name: string, company: string, email: string) => [`n:${norm(name)}|${norm(company)}`, ...(email ? [`e:${norm(email)}`] : [])];
  const companyName = (id: string | null) => existing.companies.find((c) => c.id === id)?.name ?? "";
  const seen = new Set<string>(
    target === "leads" ? existing.leads.flatMap((l) => personKeys(l.name, l.company, l.email))
      : target === "contacts" ? existing.contacts.flatMap((c) => personKeys(c.name, companyName(c.company_id), c.email))
      : existing.companies.map((c) => norm(c.name)));

  rows.forEach((cells, i) => {
    const row = i + 2; // Row 1 holds the headings.
    const raw = (key: string) => (columns[key] >= 0 ? cells[columns[key]] : undefined);
    const get = (key: string) => text(raw(key));
    const name = get("name");
    if (!name) return plan.skipped.push({ row, reason: "No name" });
    if (name.length > 120) return plan.skipped.push({ row, reason: "Name is longer than 120 characters" });
    const keys = target === "companies" ? [norm(name)] : personKeys(name, get("company"), get("email"));
    if (keys.some((k) => seen.has(k))) return plan.skipped.push({ row, reason: `${name} is already in your list or repeated in the file` });
    keys.forEach((k) => seen.add(k));

    if (target === "companies") return plan.companies.push({ name, industry: get("industry"), website: get("website"), phone: get("phone"), city: get("city") });
    if (target === "contacts") return plan.contacts.push({ name, role: get("role"), company: get("company"), email: get("email"), phone: get("phone") });

    const warn = (field: string) => plan.warnings.push({ row, reason: `${field} “${get(field.toLowerCase().replace("follow-up", "follow_up"))}” wasn’t recognised` });
    const project = toOption<Project>(raw("project"), PROJECTS), source = toOption<Source>(raw("source"), SOURCES), stage = toOption<Stage>(raw("stage"), STAGES), value = toNumber(raw("value")), follow_up = toDate(raw("follow_up"));
    const goodValue = Number.isFinite(value) && value >= 0 && value < 1e10;
    if (!project && get("project")) warn("Project");
    if (!source && get("source")) warn("Source");
    if (!stage && get("stage")) warn("Stage");
    if (!goodValue) warn("Value");
    if (follow_up === undefined) warn("Follow-up");
    plan.leads.push({
      owner_id, name, company: get("company"), email: get("email"), phone: get("phone"), city: get("city"), project: project ?? "other",
      source: source ?? "website", stage: stage ?? "new", value: goodValue ? Math.round(value * 100) / 100 : 0, follow_up: follow_up ?? null,
    });
  });

  if (target === "contacts") {
    for (const { company } of plan.contacts)
      if (company && ![...existing.companies, ...plan.companies].some((c) => sameName(c.name, company)))
        plan.companies.push({ name: company, industry: "", website: "", phone: "", city: "" });
  }
  return plan;
}
