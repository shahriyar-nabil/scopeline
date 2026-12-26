import { TemplatePage } from "@/components/template-page";

export const metadata = { title: "Ready-made proposal" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> };

/** Shows one ready-made proposal. With the id "new", starts a blank one or a copy of a proposal. */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { from } = await searchParams;
  return <TemplatePage key={id} id={id} fromQuote={from} />;
}
