export const STAGES = {
  new: "New",
  contacted: "Contacted",
  discovery: "Discovery call",
  proposal: "Proposal sent",
  won: "Won",
  lost: "Lost",
} as const;

export const SOURCES = {
  website: "Website",
  referral: "Referral",
  phone: "Phone call",
  event: "Event",
  partner: "Partner",
} as const;

export const PROJECTS = {
  website: "Website",
  webapp: "Web app",
  mobile: "Mobile app",
  shop: "Online shop",
  integration: "Integration or automation",
  support: "Support and maintenance",
  other: "Something else",
} as const;

export type Project = keyof typeof PROJECTS;
export type Stage = keyof typeof STAGES;
export type Source = keyof typeof SOURCES;

export type LeadInput = {
  owner_id: string | null; // The team member looking after it.
  name: string;
  company: string;
  email: string;
  phone: string;
  city: string;
  project: Project;
  source: Source;
  stage: Stage;
  value: number;
  follow_up: string | null; // YYYY-MM-DD
};
export type Lead = LeadInput & { id: string; created_at: string };

/** Things a person can add to a lead's timeline. */
export const LOG_KINDS = { note: "Note", call: "Call", email: "Email" } as const;
export type LogKind = keyof typeof LOG_KINDS;
export type Activity = {
  id: string; lead_id: string; /** Who did it. Null for customers. */ member_id: string | null; kind: LogKind | "created" | "stage" | "enquiry" | "answer"; body: string;
  from_stage: Stage | null; to_stage: Stage | null; created_at: string;
};

export const isClosed = (lead: Lead) => lead.stage === "won" || lead.stage === "lost";

/** Local calendar date, offset by a number of days, as YYYY-MM-DD. */
export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Groups leads by when they next need attention. Empty groups are dropped. */
export function groupByFollowUp(leads: Lead[], today = day()) {
  const groups: { title: string; leads: Lead[] }[] = [
    { title: "Overdue", leads: [] },
    { title: "Today", leads: [] },
    { title: "Coming up", leads: [] },
    { title: "No follow-up set", leads: [] },
    { title: "Closed", leads: [] },
  ];
  for (const lead of leads) {
    const i = isClosed(lead) ? 4 : !lead.follow_up ? 3 : lead.follow_up < today ? 0 : lead.follow_up === today ? 1 : 2;
    groups[i].leads.push(lead);
  }
  for (const g of groups)
    g.leads.sort((a, b) => (a.follow_up ?? "").localeCompare(b.follow_up ?? "") || a.name.localeCompare(b.name));
  return groups.filter((g) => g.leads.length);
}

export function toCsv(leads: Lead[]) {
  const columns = ["name", "company", "email", "phone", "city", "project", "source", "stage", "value", "follow_up", "created_at"] as const;
  const cell = (v: string | number | null) => {
    let s = String(v ?? "");
    // Stop spreadsheets from running text as a formula. Phone numbers keep their plus sign.
    if (/^[=+\-@\t\r]/.test(s) && !/^\+[\d\s()-]+$/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  return [columns.join(","), ...leads.map((l) => columns.map((c) => cell(l[c])).join(","))].join("\r\n");
}

export const shortDate = (date: string | Date) =>
  new Date(typeof date === "string" ? `${date}T00:00` : date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const total = (leads: Lead[]) => leads.reduce((sum, l) => sum + Number(l.value), 0);

const STAGE_POINTS: Record<Stage, number> = { new: 0, contacted: 10, discovery: 25, proposal: 35, won: 0, lost: 0 };
const SOURCE_POINTS: Record<Source, number> = { referral: 15, partner: 10, phone: 10, event: 5, website: 5 };

/** A simple 0-100 priority score, with the reasons behind it. */
export function scoreLead(lead: Lead, today = day()) {
  const reasons = [
    { label: STAGES[lead.stage], points: STAGE_POINTS[lead.stage] },
    { label: SOURCES[lead.source], points: SOURCE_POINTS[lead.source] },
    { label: "Value", points: lead.value >= 50000 ? 15 : lead.value >= 25000 ? 10 : 5 },
  ];
  if (lead.follow_up && lead.follow_up < today) reasons.push({ label: "Overdue", points: -10 });
  return { score: 30 + reasons.reduce((sum, r) => sum + r.points, 0), reasons: reasons.filter((r) => r.points) };
}

/** New leads in each of the last eight 7-day periods, oldest first. The last one ends today. */
export function leadsPerWeek(leads: Lead[]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 55);
  return Array.from({ length: 8 }, (_, i) => {
    const from = new Date(start);
    from.setDate(from.getDate() + i * 7);
    const until = new Date(from);
    until.setDate(until.getDate() + 7);
    const last = new Date(until);
    last.setDate(last.getDate() - 1);
    const count = leads.filter((l) => new Date(l.created_at) >= from && new Date(l.created_at) < until).length;
    return { from, last, count };
  });
}
