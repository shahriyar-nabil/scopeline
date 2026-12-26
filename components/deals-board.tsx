"use client";

import Link from "next/link";
import { useState } from "react";
import { isClosed, PROJECTS, STAGES, total, type Lead, type Stage } from "@/lib/leads";
import { Board } from "./board";
import { useCrm, useMoney } from "./crm-provider";
import { Avatar, CountUp, LoadError, Owner, OwnerFilter, ownedBy, Score } from "./ui";

const columns = (Object.keys(STAGES) as Stage[]).map((id) => ({ id, label: STAGES[id], color: `var(--s-${id})` }));

export function DealsBoard() {
  const { leads, error, move } = useCrm();
  const { whole: money } = useMoney();
  const [owner, setOwner] = useState("");
  if (error) return <LoadError />;
  return (
    <Board id="deals" title="Deals" hint="Drag a card to change its stage." columns={columns}
      items={leads?.filter((l) => ownedBy(l.owner_id, owner)).sort((a, b) => b.value - a.value)}
      columnOf={(l) => l.stage} nameOf={(l) => l.name} onMove={move}
      summary={(inStage) => <CountUp value={total(inStage)} format={money} />}
      actions={<OwnerFilter value={owner} onChange={setOwner} />}
      renderCard={(lead) => <DealCard lead={lead} />} />
  );
}

function DealCard({ lead }: { lead: Lead }) {
  const { whole: money } = useMoney();
  return (
    <>
      <div className="flex items-start gap-2.5 pr-7">
        <Avatar name={lead.name} />
        <div className="min-w-0 flex-1">
          <Link href={`/leads?id=${lead.id}`} draggable={false} className="block truncate font-semibold hover:underline">{lead.name}</Link>
          <p className="truncate text-sm text-muted">{lead.company || lead.city || PROJECTS[lead.project]}</p>
        </div>
      </div>
      <div className="mt-3 flex h-9 items-center justify-between">
        <span className="font-semibold tabular-nums">{money(lead.value)}</span>
        {!isClosed(lead) && <Score lead={lead} />}
      </div>
      <div className="mt-2 flex justify-between gap-2 border-t border-line pt-2 text-sm text-muted">
        <span className="truncate">{PROJECTS[lead.project]}</span><Owner id={lead.owner_id} />
      </div>
    </>
  );
}
