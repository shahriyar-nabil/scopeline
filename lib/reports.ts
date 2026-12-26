import { isClosed, SOURCES, total, type Activity, type Lead, type Source } from "./leads";

/** When each lead was last moved to its current closed stage. Changes must be oldest first. */
export function closedDates(leads: Lead[], changes: Activity[]) {
  const stage = new Map(leads.map((l) => [l.id, l.stage]));
  const dates = new Map<string, Date>();
  for (const c of changes)
    if ((c.to_stage === "won" || c.to_stage === "lost") && stage.get(c.lead_id) === c.to_stage) dates.set(c.lead_id, new Date(c.created_at));
  return dates;
}

export function buildReport(leads: Lead[], changes: Activity[], days: number, memberIds: string[], now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  const closed = closedDates(leads, changes);
  const inPeriod = (l: Lead) => (closed.get(l.id) ?? 0) >= start;
  const added = leads.filter((l) => new Date(l.created_at) >= start);
  const won = leads.filter((l) => l.stage === "won" && inPeriod(l));
  const lost = leads.filter((l) => l.stage === "lost" && inPeriod(l));
  const daysToWin = won.map((l) => (+closed.get(l.id)! - +new Date(l.created_at)) / 86400_000);

  const sources = (Object.keys(SOURCES) as Source[]).map((id) => {
    const from = (list: Lead[]) => list.filter((l) => l.source === id);
    return { id, added: from(added).length, won: from(won).length, lost: from(lost).length, value: total(from(won)) };
  }).sort((a, b) => b.value - a.value || b.added - a.added);

  // Null stands for leads nobody looks after yet.
  const people = [...memberIds, null].map((id) => {
    const theirs = (list: Lead[]) => list.filter((l) => l.owner_id === id);
    return { id, open: theirs(leads).filter((l) => !isClosed(l)).length, won: theirs(won).length, lost: theirs(lost).length, value: total(theirs(won)) };
  }).filter((p) => p.id || p.open || p.won || p.lost).sort((a, b) => b.value - a.value || b.open - a.open);

  // The last six calendar months, whatever the period.
  const months = Array.from({ length: 6 }, (_, i) => {
    const from = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1), until = new Date(now.getFullYear(), now.getMonth() - 4 + i, 1);
    const deals = leads.filter((l) => l.stage === "won" && closed.get(l.id)! >= from && closed.get(l.id)! < until);
    return { from, count: deals.length, value: total(deals) };
  });
  return {
    added: added.length, won: won.length, value: total(won), months, sources, people,
    winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null,
    daysToWin: daysToWin.length ? daysToWin.reduce((a, b) => a + b, 0) / daysToWin.length : null,
  };
}
