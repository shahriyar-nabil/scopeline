"use client";

import { Check, Download } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { day } from "@/lib/leads";
import { moneyIn } from "@/lib/money";
import type { PublicQuote } from "@/lib/public";
import { lineTotal, quoteNumber, quoteTotals } from "@/lib/quotes";
import { store } from "@/lib/store";
import { Skeleton } from "./ui";

const date = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function CustomerQuote({ token }: { token: string }) {
  const [data, setData] = useState<PublicQuote | null>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => store().publicQuote(token).then((d) => { setData(d); setFailed(false); }, () => setFailed(true)), [token]);
  useEffect(() => { load(); }, [load]);

  return (
    <main data-theme="light" className="min-h-dvh bg-page p-4 text-ink sm:py-10">
      <div className="mx-auto max-w-3xl">
        {data ? <Quote token={token} data={data} reload={load} />
          : failed ? <div role="alert" className="card p-6"><h1 className="text-xl font-semibold">Couldn’t load your proposal</h1><button onClick={load} className="btn mt-4">Try again</button></div>
          : data === undefined ? <Skeleton className="h-[36rem]" />
          : <div className="card p-6"><h1 className="text-xl font-semibold">This proposal isn’t available</h1><p className="mt-1 text-muted">It may have been withdrawn. Reply to the email you were sent to ask about it.</p></div>}
      </div>
    </main>
  );
}

function Quote({ token, data: { quote, from }, reload }: { token: string; data: PublicQuote; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [declining, setDeclining] = useState(false);
  const [name, setName] = useState(quote.customer);
  const [note, setNote] = useState("");
  const totals = quoteTotals(quote);
  const { exact } = moneyIn(quote.currency);
  const expired = !!quote.valid_until && quote.valid_until < day();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await action();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }
  const answer = (accept: boolean) => {
    if (!name.trim()) return setProblem("Enter your name.");
    run(async () => {
      try {
        await store().answerQuote(token, { version: quote.updated_at, accept, name: name.trim(), note: note.trim() });
      } finally {
        await reload(); // Shows the answer, or the newer quote if it was changed meanwhile.
      }
    });
  };

  return (
    <article className="card">
      <header className="flex flex-wrap justify-between gap-6 p-5 sm:p-8">
        <div><p className="text-lg font-semibold">{from.business_name}</p><p className="whitespace-pre-line text-sm text-muted">{[from.address, from.email, from.phone, from.tax_number && `${quote.tax_name} number ${from.tax_number}`].filter(Boolean).join("\n")}</p></div>
        <div className="sm:text-right"><h1 className="text-2xl font-semibold">Proposal {quoteNumber(quote.number)}</h1><p className="text-sm text-muted">Issued {date(quote.issued)}{quote.valid_until && <><br />Valid until {date(quote.valid_until)}</>}</p></div>
      </header>
      <div className="px-5 sm:px-8">
        <p className="text-sm text-muted">Prepared for</p><p className="font-medium">{[quote.customer, quote.company].filter(Boolean).join(", ")}</p>
        <table className="mt-6 w-full tabular-nums">
          <thead className="border-b border-line text-left text-sm text-muted"><tr><th className="py-2 font-medium">Description</th><th className="py-2 pl-3 text-right font-medium max-sm:hidden">Quantity</th><th className="py-2 pl-3 text-right font-medium max-sm:hidden">Price each</th><th className="py-2 pl-3 text-right font-medium">Amount</th></tr></thead>
          <tbody className="divide-y divide-line">{quote.items.map((item, i) => (
            <tr key={i}><td className="break-words py-3">{item.description}<span className="block text-sm text-muted sm:hidden">{item.quantity} at {exact(item.price)}</span></td><td className="py-3 pl-3 text-right max-sm:hidden">{item.quantity}</td>
              <td className="py-3 pl-3 text-right max-sm:hidden">{exact(item.price)}</td><td className="py-3 pl-3 text-right">{exact(lineTotal(item))}</td></tr>))}</tbody>
        </table>
        <dl className="ml-auto grid max-w-72 grid-cols-2 gap-y-1.5 border-t border-line pt-4 tabular-nums [&>dd]:text-right">
          <dt className="text-muted">Subtotal</dt><dd>{exact(totals.net)}</dd>{totals.tax > 0 && <><dt className="text-muted">{quote.tax_name} at {Number(quote.tax_rate)}%</dt><dd>{exact(totals.tax)}</dd></>}
          <dt className="text-lg font-semibold">Total</dt><dd className="text-lg font-semibold">{exact(totals.gross)}</dd>
        </dl>
        {quote.notes && <div className="mt-6"><h2 className="font-semibold">Notes</h2><p className="whitespace-pre-line break-words">{quote.notes}</p></div>}
      </div>

      <section aria-label="Your answer" className="mt-8 border-t border-line p-5 sm:p-8">
        {quote.status === "accepted" ? <p role="status" className="flex items-center gap-2 text-lg font-semibold"><Check aria-hidden className="text-[var(--s-won)]" />Accepted{quote.answered_by && ` by ${quote.answered_by}`}</p>
          : quote.status === "declined" ? <p role="status" className="text-lg font-semibold">Declined{quote.answered_by && ` by ${quote.answered_by}`}</p>
          : expired ? <p className="text-lg font-semibold">This proposal has expired. Please ask {from.business_name} for a new one.</p>
          : <form onSubmit={(e) => { e.preventDefault(); answer(!declining); }} className="grid gap-4">
              <h2 className="text-lg font-semibold">{declining ? "Decline this proposal" : "Happy to go ahead?"}</h2>
              <label className="max-w-sm text-sm font-medium">Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required className="field" /></label>
              {declining && <label className="text-sm font-medium">Reason (optional)<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className="field h-24 py-2" /></label>}
              <div className="flex flex-wrap gap-2">
                {declining ? <><button disabled={busy} className="btn border-danger text-danger">Decline proposal</button><button type="button" onClick={() => { setDeclining(false); setNote(""); }} className="btn">Go back</button></>
                  : <><button disabled={busy} className="btn btn-main">Accept, {exact(totals.gross)}</button><button type="button" onClick={() => setDeclining(true)} className="btn">Decline</button></>}
              </div>
            </form>}
        {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}
        <button disabled={busy} onClick={() => run(async () => (await import("@/lib/quote-pdf")).downloadQuote(quote, from))} className="btn mt-5"><Download size={16} />Download PDF</button>
      </section>
    </article>
  );
}
