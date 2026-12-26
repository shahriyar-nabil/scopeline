import { escapeHtml as escape } from "./email";
import { STAGES, type Lead } from "./leads";

type Overdue = Pick<Lead, "id" | "name" | "company" | "stage" | "follow_up">;
const date = (d: string) => new Date(`${d}T00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** Writes the reminder email. Leads must be sorted, most overdue first. */
export function reminderEmail(leads: Overdue[], appUrl: string) {
  const subject = leads.length === 1 ? "1 follow-up is overdue" : `${leads.length} follow-ups are overdue`;
  const rows = leads.slice(0, 25).map((l) => ({ url: `${appUrl}/leads?id=${l.id}`, name: [l.name, l.company].filter(Boolean).join(", "), detail: `${STAGES[l.stage]}, due ${date(l.follow_up!)}` }));
  const more = leads.length > 25 ? `And ${leads.length - 25} more.` : "";
  const footer = `Turn these emails off in Settings: ${appUrl}/settings`;
  return {
    subject,
    text: [subject, "", ...rows.map((r) => `${r.name} (${r.detail})\n${r.url}`), more, "", footer].join("\n"),
    html: `<div style="font-family:sans-serif;color:#121b2b;line-height:1.5"><h1 style="font-size:20px">${subject}</h1>${rows.map((r) =>
      `<p><a href="${escape(r.url)}" style="color:#0b6b63">${escape(r.name)}</a><br>${escape(r.detail)}</p>`).join("")}<p>${more}</p><p style="color:#58657a;font-size:13px"><a href="${escape(appUrl)}/settings" style="color:#58657a">Turn these emails off in Settings</a></p></div>`,
  };
}
