import { day, type Activity, type Lead, type LogKind, type Stage } from "./leads";
import { isUuid, looksLikeEmail, type ClientMessage, type ClientPage, type Enquiry, type EnquiryForm, type PublicQuote, type QuoteAnswer } from "./public";
import { quoteNumber, type Quote } from "./quotes";
import { sameName, type CalendarEvent, type Company, type Contact, type Data, type Inputs, type Invite, type Member, type Role, type Rows, type Settings, type Table } from "./records";
import type { Reply, Template, Ticket, TimeEntry } from "./service";
import { addDays, progress, usualMilestones, type ClientProject, type Invoice, type Task } from "./work";
import { browserClient, demoMode } from "./supabase";

export interface Store {
  list<T extends Table>(table: T): Promise<Rows[T][]>;
  create<T extends Table>(table: T, input: Inputs[T]): Promise<Rows[T]>;
  createMany<T extends Table>(table: T, inputs: Inputs[T][]): Promise<void>;
  update<T extends Table>(table: T, id: string, input: Partial<Inputs[T]>): Promise<Rows[T]>;
  remove(table: Table, id: string): Promise<void>;
  /** A lead's timeline, newest first. */
  activity(leadId: string): Promise<Activity[]>;
  log(leadId: string, kind: LogKind, body: string): Promise<Activity>;
  /** Every stage change, oldest first, for reports. */
  stageChanges(): Promise<Activity[]>;
  /** Who is logged in. Joins the team first if they are new and allowed to. */
  me(): Promise<Member>;
  members(): Promise<Member[]>;
  updateMember(id: string, changes: Partial<Pick<Member, "name" | "role" | "reminders" | "seen_at">>): Promise<void>;
  removeMember(id: string): Promise<void>;
  invites(): Promise<Invite[]>;
  invite(email: string, role: Role): Promise<void>;
  cancelInvite(email: string): Promise<void>;
  settings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<Settings>;
  /** Emails a proposal to its customer. The demo only marks it as sent. */
  sendQuote(id: string, message: string): Promise<void>;

  // For people who aren't logged in. The ones that read return null for a link that doesn't work.
  enquiryForm(key: string): Promise<EnquiryForm | null>;
  publicQuote(token: string): Promise<PublicQuote | null>;
  sendEnquiry(key: string, enquiry: Enquiry): Promise<void>;
  answerQuote(token: string, answer: QuoteAnswer): Promise<void>;
  clientPage(token: string): Promise<ClientPage | null>;
  sendClientMessage(token: string, message: ClientMessage): Promise<void>;
}

function supabaseStore(): Store {
  const db = browserClient();
  const SETTINGS = "business_name,address,email,phone,tax_number,currency,tax_name,tax_rate,enquiry_form,form_key";
  const unwrap = <T>({ data, error }: { data: unknown; error: { message: string; code?: string } | null }) => {
    if (error?.code === "23505") throw new Error("That is already in your list.");
    if (error?.code === "PGRST116") throw new Error("This no longer exists, or you aren’t allowed to change it.");
    if (error) throw new Error(error.message);
    return data as T;
  };
  // The API returns at most 1,000 rows per request.
  async function all<R>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
    const rows: R[] = [];
    for (let from = 0; ; from += 1000) {
      const next = unwrap<R[]>(await page(from, from + 999));
      rows.push(...next);
      if (next.length < 1000) return rows;
    }
  }
  return {
    list: <T extends Table>(table: T) => all<Rows[T]>((from, to) => db.from(table).select().order("id").range(from, to)),
    async createMany(table, inputs) {
      for (let i = 0; i < inputs.length; i += 500) unwrap(await db.from(table).insert(inputs.slice(i, i + 500)));
    },
    create: async (table, input) => unwrap(await db.from(table).insert(input).select().single()),
    update: async (table, id, input) => unwrap(await db.from(table).update(input as object).eq("id", id).select().single()),
    remove: async (table, id) => void unwrap(await db.from(table).delete().eq("id", id).select().single()),
    activity: (id) => all((from, to) => db.from("lead_activity").select().eq("lead_id", id).order("created_at", { ascending: false }).order("id").range(from, to)),
    log: async (lead_id, kind, body) => unwrap(await db.from("lead_activity").insert({ lead_id, kind, body }).select().single()),
    stageChanges: () => all((from, to) => db.from("lead_activity").select().eq("kind", "stage").order("created_at").order("id").range(from, to)),
    me: async () => unwrap(await db.rpc("join_team").single()),
    members: () => all((from, to) => db.from("members").select("id,name,email,role,reminders,seen_at,created_at").order("created_at").order("id").range(from, to)),
    updateMember: async (id, changes) => void unwrap(await db.from("members").update(changes).eq("id", id).select("id").single()),
    removeMember: async (id) => void unwrap(await db.from("members").delete().eq("id", id).select("id").single()),
    invites: () => all((from, to) => db.from("invites").select().order("created_at").order("email").range(from, to)),
    invite: async (email, role) => void unwrap(await db.from("invites").insert({ email: email.toLowerCase(), role })),
    cancelInvite: async (email) => void unwrap(await db.from("invites").delete().eq("email", email)),
    settings: async () => unwrap(await db.from("settings").select(SETTINGS).single()),
    saveSettings: async ({ form_key: _, ...settings }) => unwrap(await db.from("settings").update(settings).eq("id", true).select(SETTINGS).single()),
    async sendQuote(id, message) {
      const response = await fetch("/api/quotes/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, message }) });
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The server didn’t answer. Try again.");
    },
    enquiryForm: async (key) => (isUuid(key) ? unwrap(await db.rpc("enquiry_form", { p_key: key })) : null),
    publicQuote: async (token) => (isUuid(token) ? unwrap(await db.rpc("public_quote", { p_token: token })) : null),
    sendEnquiry: async (key, e) => void unwrap(await db.rpc("submit_enquiry", { p_key: key, p_name: e.name, p_company: e.company, p_email: e.email, p_phone: e.phone, p_project: e.project, p_message: e.message })),
    answerQuote: async (token, a) => void unwrap(await db.rpc("answer_quote", { p_token: token, p_version: a.version, p_accept: a.accept, p_name: a.name, p_note: a.note })),
    clientPage: async (token) => (isUuid(token) ? unwrap(await db.rpc("client_page", { p_token: token })) : null),
    sendClientMessage: async (token, m) => void unwrap(await db.rpc("client_message", { p_token: token, p_ticket: m.ticket, p_name: m.name, p_title: m.title, p_body: m.body })),
  };
}

type DemoData = Data & { activity: Activity[]; settings: Settings; members: Member[]; invites: Invite[]; me: string; nextQuote: number; nextInvoice: number; nextTicket: number };
const DEMO_KEY = "scopeline-demo-3";

function seed(): DemoData {
  const members: Member[] = [
    { id: "demo-me", name: "Alex Morgan", email: "alex@example.com", role: "admin", reminders: false, seen_at: new Date(Date.now() - 0.5 * 86400_000).toISOString(), created_at: new Date(Date.now() - 300 * 86400_000).toISOString() },
    { id: "demo-sam", name: "Sam Rivera", email: "sam@example.com", role: "staff", reminders: false, seen_at: new Date(Date.now() - 0.5 * 86400_000).toISOString(), created_at: new Date(Date.now() - 210 * 86400_000).toISOString() },
    { id: "demo-jordan", name: "Jordan Lee", email: "jordan@example.com", role: "staff", reminders: false, seen_at: new Date(Date.now() - 0.5 * 86400_000).toISOString(), created_at: new Date(Date.now() - 95 * 86400_000).toISOString() },
  ];
  const rows: [string, string, string, Lead["project"], Lead["source"], Lead["stage"], number, number | null, number | null][] = [
    ["Nadia Rahman", "Harbour Logistics", "Rotterdam", "webapp", "referral", "proposal", 84000, -2, 0],
    ["Owen Pritchard", "Pritchard Foods", "Chicago", "shop", "phone", "discovery", 46500, 0, 1],
    ["Grace Adeyemi", "Kiln Street Studios", "London", "website", "website", "new", 18900, 0, null],
    ["Callum Reid", "Reid & Sons Furniture", "Glasgow", "shop", "event", "contacted", 31750, 1, 0],
    ["Mei Lin Tan", "Northgate Academy", "Singapore", "webapp", "partner", "discovery", 67300, 4, 2],
    ["Tom Hartley", "", "Austin", "mobile", "website", "new", 24000, 6, null],
    ["Isla Fraser", "Lochside Stays", "Edinburgh", "website", "website", "contacted", 12800, null, 1],
    ["Samir Haddad", "Haddad Bakery", "Dubai", "shop", "referral", "won", 27600, null, 0],
    ["Ruth Bennett", "Fold Farm Shop", "Leeds", "shop", "event", "lost", 14300, null, 1],
    ["Priya Nair", "Nair Dental", "Toronto", "integration", "referral", "contacted", 38600, 2, 2],
    ["Ewan Doyle", "Doyle Haulage", "Dublin", "mobile", "phone", "proposal", 112400, 3, 0],
    ["Hannah Cole", "", "Seattle", "website", "website", "new", 9200, 1, 1],
    ["Victor Osei", "Osei Print Works", "Accra", "integration", "partner", "won", 52900, null, 1],
    ["Lucy Marsh", "Marsh Lane Nurseries", "Bristol", "webapp", "referral", "discovery", 41700, 5, 1],
    ["Aled Morgan", "Morgan Auto Group", "Cardiff", "support", "event", "contacted", 19800, -1, 2],
    ["Sofia Lindqvist", "The Net Loft", "Stockholm", "website", "website", "won", 33100, null, 0],
    ["Joan Whitlock", "Whitlock Brewing", "Portland", "shop", "referral", "won", 71400, null, 1],
    ["Peter Nowak", "Nowak Cabinets", "Warsaw", "webapp", "partner", "won", 48250, null, 2],
    ["Anita Desai", "Desai Textiles", "Mumbai", "integration", "event", "won", 59800, null, 0],
  ];
  const leads = rows.map(([name, company, city, project, source, stage, value, due, owner], i): Lead => ({
    id: `demo-${i + 1}`, name, company, city, project, source, stage, value, owner_id: owner === null ? null : members[owner].id,
    email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`,
    phone: `+1 555 01${String(i).padStart(2, "0")}`,
    follow_up: due === null ? null : day(due),
    created_at: new Date(Date.now() - (i * i * 0.22 + i * 0.4 + 0.1) * 86400_000).toISOString(),
  }));
  // Older wins, so the monthly report has something to show.
  [170, 125, 88].forEach((days, i) => { leads[16 + i].created_at = new Date(Date.now() - days * 86400_000).toISOString(); });
  const ago = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();
  const entry = (lead: Lead, i: number, kind: Activity["kind"], created_at: string, more: Partial<Activity> = {}): Activity =>
    ({ id: `demo-ac-${lead.id}-${kind}-${i}`, lead_id: lead.id, kind, member_id: lead.owner_id, body: "", from_stage: null, to_stage: null, created_at, ...more });
  // Walk each lead through the stages before its current one, evenly spaced since it was added.
  const path: Stage[] = ["new", "contacted", "discovery", "proposal", "won"];
  const activity = leads.flatMap((l) => {
    const steps = l.stage === "lost" ? (["new", "contacted", "lost"] as Stage[]) : path.slice(0, path.indexOf(l.stage) + 1);
    const start = +new Date(l.created_at), gap = Math.min(Date.now() - start, 38 * 86400_000) / (steps.length + 1);
    return [entry(l, 0, "created", l.created_at), ...steps.slice(1).map((to_stage, i) =>
      entry(l, i, "stage", new Date(start + gap * (i + 1)).toISOString(), { from_stage: steps[i], to_stage }))];
  });
  activity.push(
    { ...entry(leads[0], 1, "note", ago(0.05)), body: "Sent the proposal for the driver booking app. Nadia is checking the timeline with their operations team." },
    { ...entry(leads[0], 2, "call", ago(0.02)), body: "Spoke for ten minutes. She wants to split the work into two phases." },
  );
  const created_at = new Date(Date.now() - 60 * 86400_000).toISOString();
  const industries: Record<string, string> = {
    "Harbour Logistics": "Logistics", "Pritchard Foods": "Food and drink", "Kiln Street Studios": "Property", "Reid & Sons Furniture": "Retail",
    "Northgate Academy": "Education", "Lochside Stays": "Hospitality", "Haddad Bakery": "Food and drink", "Fold Farm Shop": "Retail",
    "Nair Dental": "Healthcare", "Doyle Haulage": "Logistics", "Osei Print Works": "Manufacturing", "Marsh Lane Nurseries": "Education",
    "Morgan Auto Group": "Automotive", "The Net Loft": "Hospitality",
    "Whitlock Brewing": "Food and drink", "Nowak Cabinets": "Manufacturing", "Desai Textiles": "Manufacturing",
  };
  const withCompany = leads.filter((l) => l.company);
  const companies = withCompany.map((l, i): Company => ({
    id: `demo-co-${i + 1}`, created_at, name: l.company, industry: industries[l.company] ?? "", city: l.city, phone: l.phone,
    website: `${l.company.toLowerCase().replace(/[^a-z]+/g, "-")}.example.com`,
  }));
  const idOf = (name: string) => companies.find((c) => c.name === name)!.id;
  const roles = ["Operations director", "Head of digital", "Studio manager", "Managing partner", "Head of IT", "Owner", "Owner", "Shop manager", "Practice manager", "Fleet director", "Owner", "Operations manager", "Marketing manager", "Owner", "Head of sales", "Owner", "Managing director"];
  const contacts = withCompany.map((l, i): Contact => ({
    id: `demo-ct-${i + 1}`, created_at, name: l.name, role: roles[i], email: l.email, phone: l.phone, company_id: idOf(l.company),
  }));
  const extra: [string, string, string][] = [
    ["Daniel Okafor", "IT manager", "Harbour Logistics"], ["Helen Shaw", "Principal", "Northgate Academy"],
    ["Martin Doyle", "Finance director", "Doyle Haulage"], ["Beth Pritchard", "Product owner", "Pritchard Foods"],
  ];
  extra.forEach(([name, role, company], i) => contacts.push({
    id: `demo-ct-x${i}`, created_at, name, role, company_id: idOf(company), email: `${name.toLowerCase().replace(" ", ".")}@example.com`, phone: `+1 555 015${i}`,
  }));
  const plan: [string, CalendarEvent["kind"], number, string | null, number][] = [
    ["Discovery call with Pritchard Foods", "call", 0, "10:00", 1], ["Intro call with Grace", "call", 0, "14:30", 2],
    ["Call Callum about payment options", "call", 1, "09:15", 3], ["Proposal review with Doyle Haulage", "meeting", 3, "11:00", 10],
    ["Scoping workshop with Northgate", "workshop", 4, "13:00", 4], ["Workshop with Marsh Lane", "workshop", 5, "09:30", 13],
    ["Osei order system goes live", "launch", 16, "08:00", 12], ["Haddad Bakery shop launch", "launch", -8, "08:00", 7],
    ["Proposal review with Harbour", "meeting", -6, "15:00", 0], ["Team pipeline review", "meeting", -1, "09:00", -1],
  ];
  const events = plan.map(([title, kind, offset, time, lead], i): CalendarEvent => ({
    id: `demo-ev-${i + 1}`, created_at, title, kind, date: day(offset), time, notes: "", lead_id: leads[lead]?.id ?? null,
  }));
  const quotes = ([
    { id: "demo-q-1", number: 1, lead_id: leads[12].id, customer: "Victor Osei", company: "Osei Print Works", email: leads[12].email, status: "accepted", issued: day(-20), valid_until: day(10),
      currency: "USD", tax_name: "VAT", tax_rate: 0, notes: "", created_at: ago(20), items: [{ description: "Order system integration (days)", quantity: 46, price: 850 }, { description: "Testing and launch (days)", quantity: 12, price: 850 }, { description: "Three months of support", quantity: 1, price: 3600 }] },
    { id: "demo-q-2", number: 2, lead_id: leads[0].id, customer: "Nadia Rahman", company: "Harbour Logistics", email: leads[0].email, status: "sent", issued: day(-3), valid_until: day(27),
      currency: "USD", tax_name: "VAT", tax_rate: 0, notes: "Includes two rounds of design changes. Hosting is billed separately.", created_at: ago(3), items: [{ description: "Discovery and design (days)", quantity: 15, price: 900 }, { description: "Driver booking app, build (days)", quantity: 70, price: 850 }, { description: "Testing, launch and handover", quantity: 1, price: 11000 }] },
  ] satisfies Partial<Quote>[]).map((q): Quote => ({ ...q, token: q.id, updated_at: q.created_at, sent_at: q.created_at, sent_to: q.email, answered_at: null, answered_by: "" }));
  const projects = ([
    // name, lead, owner, status, start, due, milestones finished, notes
    ["Osei order system", 12, 1, "active", -14, 16, 2, "Links the print shop’s orders to its accounts and delivery systems."],
    ["The Net Loft website", 15, 0, "active", -12, 21, 1, "New website with online table booking."],
    ["Nowak cabinet planner", 17, 2, "active", -52, -2, 3, "Customers design a cabinet and get a price."],
    ["Desai stock sync", 18, 0, "planning", 5, 65, 0, "Keeps stock levels the same in the warehouse and the online shop."],
    ["Haddad Bakery online shop", 7, 0, "done", -40, -8, 4, "Cake orders with delivery slots."],
    ["Whitlock Brewing shop", 16, 1, "done", -120, -45, 4, "Beer subscriptions and a members’ area."],
  ] as [string, number, number, ClientProject["status"], number, number, number, string][]).map(([name, lead, owner, status, start, due, finished, notes], i): ClientProject => ({
    id: `demo-p-${i + 1}`, created_at: ago(Math.max(1, -start + 3)), name, notes, status, lead_id: leads[lead].id, company: leads[lead].company, type: leads[lead].project, owner_id: members[owner].id,
    start_date: day(start), due_date: day(due), budget: leads[lead].value, portal: i < 3, token: `demo-p-${i + 1}`, milestones: usualMilestones(day(start), day(due)).map((m, n) => ({ ...m, done: n < finished })),
  }));
  const tasks = ([
    // project, title, status, priority, person, due
    [0, "Map order fields to the accounts system", "done", "normal", 1, -8], [0, "Connect the delivery service", "done", "high", 1, -4], [0, "Send failed orders to a retry list", "review", "high", 2, 1],
    [0, "Test with last month’s orders", "doing", "normal", 1, 4], [0, "Write the staff guide", "todo", "low", 0, 12],
    [1, "Agree page list with Sofia", "done", "normal", 0, -9], [1, "Design the home and menu pages", "review", "high", 0, 0], [1, "Build the booking form", "doing", "high", 2, 3],
    [1, "Collect food photos", "todo", "normal", 0, 6], [1, "Set up page addresses and redirects", "todo", "low", 2, 14],
    [2, "Price calculator", "done", "high", 2, -20], [2, "3D preview on phones", "doing", "high", 2, -3], [2, "Save and share a design", "done", "normal", 1, -12], [2, "Fix rounding in shelf sizes", "review", "normal", 1, 0],
    [3, "Kick-off call with Anita", "todo", "high", 0, 5], [3, "Get access to the warehouse system", "todo", "normal", null, 7],
    [null, "Update our case studies page", "todo", "low", 1, null],
  ] as [number | null, string, Task["status"], Task["priority"], number | null, number | null][]).map(([project, title, status, priority, person, due], i): Task => ({
    id: `demo-t-${i + 1}`, created_at: ago(15 - i * 0.5), project_id: project === null ? null : projects[project].id, title, status, priority, assignee_id: person === null ? null : members[person].id, due: due === null ? null : day(due), notes: "",
  }));
  const invoices = ([
    // project, line, amount, status, issued, days to pay, days ago it was paid
    [5, "Whitlock Brewing shop, full payment", 71400, "paid", -50, 14, 41], [4, "Haddad Bakery online shop, payment 1 of 2 (50%)", 13800, "paid", -40, 14, 30], [2, "Nowak cabinet planner, payment 1 of 2 (50%)", 24125, "paid", -50, 14, 38],
    [2, "Nowak cabinet planner, payment 2 of 2 (50%)", 24125, "sent", -20, 14, null], [0, "Proposal P-0001, payment 1 of 3 (40%)", 21160, "paid", -14, 14, 6], [4, "Haddad Bakery online shop, payment 2 of 2 (50%)", 13800, "paid", -8, 14, 2],
    [1, "The Net Loft website, payment 1 of 2 (50%)", 16550, "sent", -10, 14, null], [0, "Proposal P-0001, payment 2 of 3 (30%)", 15870, "sent", -1, 14, null], [0, "Proposal P-0001, payment 3 of 3 (30%)", 15870, "draft", 16, 14, null],
  ] as [number, string, number, Invoice["status"], number, number, number | null][]).map(([project, description, price, status, issued, terms, paid], i): Invoice => {
    const lead = leads.find((l) => l.id === projects[project].lead_id)!;
    return { id: `demo-i-${i + 1}`, number: i + 1, created_at: ago(Math.max(0, -issued)), project_id: projects[project].id, quote_id: project === 0 ? "demo-q-1" : null, customer: lead.name, company: lead.company, email: lead.email, status,
      issued: day(issued), due: addDays(day(issued), terms), paid_on: paid === null ? null : day(-paid), currency: "USD", tax_name: "VAT", tax_rate: 0, notes: "", items: [{ description, quantity: 1, price }] };
  });
  const templates = ([
    ["Company website", "website", "Includes two rounds of design changes. You provide the text and photos.", [["Page plan and design (days)", 6, 850], ["Build and content (days)", 9, 850], ["Search setup, testing and launch", 1, 1900]]],
    ["Mobile app", "mobile", "One app for iPhone and Android. App store fees are billed separately.", [["Discovery and screen design (days)", 12, 900], ["App build (days)", 45, 850], ["Server and admin area (days)", 18, 850], ["Testing and app store launch", 1, 7500]]],
    ["Online shop", "shop", "Up to 200 products loaded for you. Payment provider fees are not included.", [["Shop design (days)", 8, 850], ["Shop build with payments and delivery (days)", 22, 850], ["Product import and staff training", 1, 3200]]],
    ["Monthly support", "support", "Paid monthly. Unused hours don’t carry over.", [["Support and small changes (hours)", 10, 110], ["Hosting, updates and backups", 1, 180]]],
  ] as [string, Template["type"], string, [string, number, number][]][]).map(([name, type, notes, items], i): Template => ({
    id: `demo-tp-${i + 1}`, created_at: ago(50 - i), name, type, notes, items: items.map(([description, quantity, price]) => ({ description, quantity, price })),
  }));
  const times = ([
    // days ago, person, project, minutes, note
    [0, 0, 1, 90, "Menu page design"], [0, 1, 0, 120, "Testing with last month’s orders"], [0, 2, 2, 150, "3D preview on phones"], [1, 0, 1, 210, "Home page design"], [1, 1, 0, 240, "Retry list"], [1, 2, 1, 180, "Booking form"],
    [2, 0, null, 60, "Team planning"], [2, 1, 0, 300, "Delivery service connection"], [2, 2, 2, 270, "Shelf size rounding"], [3, 0, 3, 75, "Kick-off notes"], [3, 1, 2, 195, "Saved designs"], [3, 2, 1, 330, "Booking form"],
    [4, 0, 1, 240, "Page list with Sofia"], [4, 1, 0, 285, "Order fields"], [4, 2, 2, 315, "Price calculator"], [7, 0, 1, 180, "Workshop"], [7, 1, 0, 360, "Order fields"], [7, 2, 2, 300, "Price calculator"], [8, 1, 0, 345, "Accounts system"], [8, 2, 2, 390, "3D preview"],
    [9, 0, 4, 120, "Launch support"], [9, 1, 0, 270, "Accounts system"], [9, 2, 2, 240, "3D preview"], [10, 0, 4, 165, "Launch checks"], [10, 2, 2, 360, "3D preview"],
  ] as [number, number, number | null, number, string][]).map(([days, person, project, minutes, note], i): TimeEntry => ({
    id: `demo-tm-${i + 1}`, created_at: ago(days), member_id: members[person].id, project_id: project === null ? null : projects[project].id, date: day(-days), minutes, note,
  }));
  const tickets = ([
    // project, title, details, from the client, status, priority, person, days ago
    [5, "Add a gift subscription", "Can customers buy a subscription as a gift before the holidays?", true, "solved", "normal", 1, 21],
    [4, "Delivery slots show the wrong day", "Customers in the evening see tomorrow’s slots as today.", true, "solved", "high", 0, 6],
    [0, "Two orders arrived twice", "Orders 4411 and 4418 are in our accounts system two times.", true, "open", "high", 1, 1.2],
    [2, "Price is not shown for oak", "When I pick oak, the price stays empty.", true, "waiting", "normal", 2, 2],
    [1, "Can we use our own photos?", "We have new photos of the terrace. How should we send them?", true, "open", "normal", null, 0.15],
    [4, "Renew the web address", "The address runs out next month. Check with Samir who pays for it.", false, "open", "low", 0, 3],
  ] as [number, string, string, boolean, Ticket["status"], Ticket["priority"], number | null, number][]).map(([project, title, body, from_client, status, priority, person, days], i): Ticket => ({
    id: `demo-k-${i + 1}`, number: i + 1, created_at: ago(days), project_id: projects[project].id, title, body, from_client, status, priority, assignee_id: person === null ? null : members[person].id, customer: leads.find((l) => l.id === projects[project].lead_id)!.name,
  }));
  const replies = ([
    // ticket, person or null for the client, internal note, days ago, text
    [0, 1, false, 20, "Yes. It’s live now: choose “Send as a gift” at checkout."], [1, 0, false, 5.5, "Thanks for telling us. This is fixed, and the slots now follow your shop’s time."], [1, null, false, 5, "Works perfectly now, thank you."], [1, 0, true, 4.9, "Add a test for evening orders."],
    [2, 1, false, 1, "We found the cause and are testing a fix today. Could you send us one more example?"], [2, null, false, 0.3, "Order 4425 from this morning is also there twice."], [2, 1, true, 0.2, "The delivery service sends its message again after 30 seconds."],
    [3, 2, false, 1.5, "Which size did you choose? Oak has no price above 240 cm yet."],
  ] as [number, number | null, boolean, number, string][]).map(([ticket, person, internal, days, body], i): Reply => ({
    id: `demo-r-${i + 1}`, created_at: ago(days), ticket_id: tickets[ticket].id, member_id: person === null ? null : members[person].id, author: person === null ? tickets[ticket].customer : "", internal, body,
  }));
  const settings: Settings = { business_name: "Example Software Studio", address: "14 Example Street\nSuite 200", email: "hello@example.com", phone: "+1 555 0100", tax_number: "", currency: "USD", tax_name: "VAT", tax_rate: 0, enquiry_form: true, form_key: "demo" };
  return { leads, companies, contacts, events, quotes, projects, tasks, invoices, templates, times, tickets, replies, activity, settings, members, invites: [], me: "demo-me", nextQuote: 3, nextInvoice: invoices.length + 1, nextTicket: tickets.length + 1 };
}

function demoStore(): Store {
  const read = (): DemoData => {
    const saved = localStorage.getItem(DEMO_KEY);
    if (saved) return JSON.parse(saved);
    const data = seed();
    localStorage.setItem(DEMO_KEY, JSON.stringify(data));
    return data;
  };
  const write = <T>(change: (data: DemoData) => T) => {
    const data = read();
    const result = change(data);
    localStorage.setItem(DEMO_KEY, JSON.stringify(data));
    return result;
  };
  const stamp = () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() });

  // These mirror the constraints and triggers in supabase/migrations.
  function checkName(d: DemoData, table: Table, input: object, id?: string) {
    if (table === "companies" && "name" in input && d.companies.some((c) => c.id !== id && sameName(c.name, String(input.name))))
      throw new Error("That is already in your list.");
  }
  function addCompany(d: DemoData, lead: Lead) {
    if (lead.company.trim() && !d.companies.some((c) => sameName(c.name, lead.company)))
      d.companies.push({ ...stamp(), name: lead.company.trim(), city: lead.city, industry: "", website: "", phone: "" });
  }

  function record(d: DemoData, lead_id: string, more: Partial<Activity> & Pick<Activity, "kind">) {
    const item: Activity = { ...stamp(), lead_id, member_id: d.me, body: "", from_stage: null, to_stage: null, ...more };
    d.activity.push(item);
    return item;
  }
  function insert<T extends Table>(d: DemoData, table: T, input: Inputs[T]) {
    checkName(d, table, input);
    const row = { ...input, ...stamp(), ...(table === "quotes" && { number: d.nextQuote++, token: crypto.randomUUID(), sent_at: null, sent_to: "", answered_at: null, answered_by: "", updated_at: new Date().toISOString() }), ...(table === "invoices" && { number: d.nextInvoice++ }),
      ...(table === "projects" && { token: crypto.randomUUID() }), ...(table === "times" && { member_id: d.me }), ...(table === "tickets" && { number: d.nextTicket++, from_client: false }), ...(table === "replies" && { member_id: d.me, author: "" }) } as unknown as Rows[T];
    (d[table] as Rows[T][]).push(row);
    if (table === "leads") {
      const lead = row as Lead;
      addCompany(d, lead);
      record(d, lead.id, { kind: "created" });
      if (lead.stage !== "new") record(d, lead.id, { kind: "stage", to_stage: lead.stage });
    }
    if (table === "replies") moveTicket(d, row as Reply);
    return row;
  }
  function moveTicket(d: DemoData, reply: Reply) {
    const ticket = d.tickets.find((t) => t.id === reply.ticket_id)!;
    if (reply.author) ticket.status = "open";
    else if (!reply.internal && ticket.status === "open") ticket.status = "waiting";
  }
  /** People change their own time. Admins can change anyone's. */
  function ownTime(d: DemoData, entry?: TimeEntry) {
    if (entry?.member_id !== d.me) admin(d);
  }

  function guardAnswer(quote: Quote, input: Partial<Quote>) {
    const content = ["customer", "company", "issued", "valid_until", "currency", "tax_name", "tax_rate", "items", "notes"] as const;
    const status = input.status ?? quote.status;
    if (quote.answered_at && quote.status === "accepted" && status === "accepted" && content.some((k) => k in input && JSON.stringify(input[k]) !== JSON.stringify(quote[k])))
      throw new Error("The customer has accepted this proposal. Set its status to draft before changing it.");
    if (status !== quote.status) Object.assign(quote, { answered_at: null, answered_by: "" });
    quote.updated_at = new Date().toISOString();
  }
  function admin(d: DemoData) {
    if (d.members.find((m) => m.id === d.me)?.role !== "admin") throw new Error("Only an admin can do that.");
  }
  function lastAdmin(d: DemoData, id: string) {
    if (!d.members.some((m) => m.id !== id && m.role === "admin")) throw new Error("The team needs at least one admin.");
  }
  function moveLead(d: DemoData, lead: Lead, stage: Stage) {
    if (lead.stage === stage) return;
    record(d, lead.id, { kind: "stage", from_stage: lead.stage, to_stage: stage });
    lead.stage = stage;
  }

  return {
    list: async <T extends Table>(table: T) => read()[table] as Rows[T][],
    create: async (table, input) => write((d) => insert(d, table, input)),
    createMany: async (table, inputs) => write((d) => inputs.forEach((input) => insert(d, table, input))),
    update: async <T extends Table>(table: T, id: string, input: Partial<Inputs[T]>) => write((d) => {
      const row = (d[table] as Rows[T][]).find((r) => r.id === id);
      if (!row) throw new Error("This record no longer exists.");
      checkName(d, table, input, id);
      if (table === "times") ownTime(d, row as TimeEntry);
      if (table === "companies" && "name" in input) {
        const before = (row as Company).name;
        for (const r of [...d.leads, ...d.projects]) if (sameName(r.company, before)) r.company = String(input.name);
      }
      if (table === "leads" && "stage" in input && input.stage !== (row as Lead).stage)
        record(d, id, { kind: "stage", from_stage: (row as Lead).stage, to_stage: input.stage as Stage });
      if (table === "quotes") guardAnswer(row as Quote, input as Partial<Quote>);
      Object.assign(row, input);
      if (table === "leads") addCompany(d, row as Lead);
      return row;
    }),
    remove: async (table, id) => write((d) => {
      if (table === "times") ownTime(d, d.times.find((t) => t.id === id));
      else if (table !== "events" && table !== "tasks") admin(d);
      Object.assign(d, { [table]: (d[table] as { id: string }[]).filter((r) => r.id !== id) });
      if (table === "leads") {
        d.activity = d.activity.filter((a) => a.lead_id !== id);
        for (const e of [...d.events, ...d.quotes, ...d.projects]) if (e.lead_id === id) e.lead_id = null;
      }
      if (table === "quotes") for (const i of d.invoices) if (i.quote_id === id) i.quote_id = null;
      if (table === "projects") {
        d.tasks = d.tasks.filter((t) => t.project_id !== id);
        for (const r of [...d.invoices, ...d.times, ...d.tickets]) if (r.project_id === id) r.project_id = null;
      }
      if (table === "tickets") d.replies = d.replies.filter((r) => r.ticket_id !== id);
      if (table === "companies") for (const c of d.contacts) if (c.company_id === id) c.company_id = null;
    }),
    activity: async (id) => read().activity.filter((a) => a.lead_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    log: async (lead_id, kind, body) => write((d) => record(d, lead_id, { kind, body })),
    stageChanges: async () => read().activity.filter((a) => a.kind === "stage").sort((a, b) => a.created_at.localeCompare(b.created_at)),
    me: async () => { const d = read(); return d.members.find((m) => m.id === d.me)!; },
    members: async () => read().members,
    updateMember: async (id, changes) => write((d) => {
      const member = d.members.find((m) => m.id === id)!;
      if (changes.role && changes.role !== member.role) { admin(d); if (member.role === "admin") lastAdmin(d, id); }
      Object.assign(member, changes);
    }),
    removeMember: async (id) => write((d) => {
      admin(d);
      if (d.members.find((m) => m.id === id)?.role === "admin") lastAdmin(d, id);
      d.members = d.members.filter((m) => m.id !== id);
      for (const r of [...d.leads, ...d.projects]) if (r.owner_id === id) r.owner_id = null;
      for (const t of [...d.tasks, ...d.tickets]) if (t.assignee_id === id) t.assignee_id = null;
      for (const a of [...d.activity, ...d.times, ...d.replies]) if (a.member_id === id) a.member_id = null;
    }),
    invites: async () => read().invites,
    invite: async (email, role) => write((d) => {
      admin(d);
      if (d.invites.some((i) => sameName(i.email, email))) throw new Error("That is already in your list.");
      d.invites.push({ email: email.toLowerCase(), role, created_at: new Date().toISOString() });
    }),
    cancelInvite: async (email) => write((d) => { admin(d); d.invites = d.invites.filter((i) => i.email !== email); }),
    settings: async () => read().settings,
    saveSettings: async (settings) => write((d) => { admin(d); return (d.settings = settings); }),
    sendQuote: async (id, message) => write((d) => {
      const quote = d.quotes.find((q) => q.id === id);
      if (!quote) throw new Error("This proposal no longer exists.");
      if (!d.settings.business_name) throw new Error("Add your company name in Settings first, so the customer knows who it’s from.");
      if (!looksLikeEmail(quote.email)) throw new Error("Add the customer’s email address first.");
      if (quote.valid_until && quote.valid_until < day()) throw new Error("This proposal has expired. Change its valid until date first.");
      const now = new Date().toISOString();
      Object.assign(quote, { status: "sent", sent_at: now, sent_to: quote.email, answered_at: null, answered_by: "", updated_at: now });
      const lead = d.leads.find((l) => l.id === quote.lead_id);
      if (!lead) return;
      record(d, lead.id, { kind: "email", body: `Sent proposal ${quoteNumber(quote.number)} to ${quote.email}.\n\n${message}` });
      if (["new", "contacted", "discovery"].includes(lead.stage)) moveLead(d, lead, "proposal");
    }),
    async enquiryForm(key) {
      const { settings } = read();
      return settings.enquiry_form && key === settings.form_key ? settings : null;
    },
    async publicQuote(token) {
      const d = read();
      const quote = d.quotes.find((q) => q.token === token && q.status !== "draft");
      return quote ? { quote, from: d.settings } : null;
    },
    sendEnquiry: async (_key, { message, ...person }) => write((d) => {
      if (!d.settings.enquiry_form) throw new Error("This form is not taking enquiries.");
      const lead = insert(d, "leads", { ...person, city: "", owner_id: null, source: "website", stage: "new", value: 0, follow_up: day() });
      record(d, lead.id, { kind: "enquiry", member_id: null, body: message });
    }),
    answerQuote: async (token, { version, accept, name, note }) => write((d) => {
      const quote = d.quotes.find((q) => q.token === token);
      if (quote?.status !== "sent") throw new Error("This proposal has already been answered.");
      if (quote.updated_at !== version) throw new Error("This proposal has changed since you opened it. Please check it again.");
      if (quote.valid_until && quote.valid_until < day()) throw new Error("This proposal has expired. Please ask for a new one.");
      const now = new Date().toISOString();
      Object.assign(quote, { status: accept ? "accepted" : "declined", answered_at: now, answered_by: name, updated_at: now });
      const lead = d.leads.find((l) => l.id === quote.lead_id);
      if (!lead) return;
      if (accept) moveLead(d, lead, "won");
      else if (lead.stage !== "won" && lead.stage !== "lost") lead.follow_up = day();
      record(d, lead.id, { kind: "answer", member_id: null, body: `${name} ${accept ? "accepted" : "declined"} proposal ${quoteNumber(quote.number)}${note ? `:\n${note}` : "."}` });
    }),
    async clientPage(token) {
      const d = read();
      const project = d.projects.find((p) => p.token === token && p.portal);
      if (!project) return null;
      return {
        project: { ...project, progress: progress(project, d.tasks) }, from: d.settings,
        invoices: d.invoices.filter((i) => i.project_id === project.id && i.status !== "draft").sort((a, b) => a.number - b.number),
        tickets: d.tickets.filter((t) => t.project_id === project.id).sort((a, b) => b.number - a.number).map((t) => ({
          ...t, replies: d.replies.filter((r) => r.ticket_id === t.id && !r.internal).sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map((r) => ({ ...r, from_client: !!r.author, name: r.author || (d.members.find((m) => m.id === r.member_id)?.name ?? d.settings.business_name) })),
        })),
      };
    },
    sendClientMessage: async (token, { ticket, name, title, body }) => write((d) => {
      const project = d.projects.find((p) => p.token === token && p.portal);
      if (!project) throw new Error("This page is no longer available.");
      if (!ticket) return void d.tickets.push({ ...stamp(), number: d.nextTicket++, project_id: project.id, title, body, customer: name, from_client: true, status: "open", priority: "normal", assignee_id: null });
      if (!d.tickets.some((t) => t.id === ticket && t.project_id === project.id)) throw new Error("This ticket no longer exists.");
      const reply: Reply = { ...stamp(), ticket_id: ticket, member_id: null, author: name, body, internal: false };
      d.replies.push(reply);
      moveTicket(d, reply);
    }),
  };
}

let current: Store | undefined;
/** Demo only: look at the app as another team member. */
export function demoSwitch(id: string) {
  const data = JSON.parse(localStorage.getItem(DEMO_KEY)!) as DemoData;
  localStorage.setItem(DEMO_KEY, JSON.stringify({ ...data, me: id }));
}

export const store = () => (current ??= demoMode ? demoStore() : supabaseStore());
