import { InvoicePage } from "@/components/invoice-page";
import { SplitInvoices } from "@/components/split-invoices";

export const metadata = { title: "Invoice" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ project?: string; quote?: string }> };

/** Shows one invoice. With the id "new", starts a blank one, or splits an accepted proposal into payments. */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { project, quote } = await searchParams;
  return id === "new" && quote ? <SplitInvoices quoteId={quote} /> : <InvoicePage key={id} id={id} projectId={project} />;
}
