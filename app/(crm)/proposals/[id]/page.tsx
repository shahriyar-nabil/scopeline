import { QuotePage } from "@/components/quote-page";

export const metadata = { title: "Proposal" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ lead?: string; template?: string }> };

/** Shows one proposal, or a blank one (optionally for a lead, or from a ready-made one) when the id is "new". */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { lead, template } = await searchParams;
  return <QuotePage key={id} id={id} leadId={lead} templateId={template} />;
}
