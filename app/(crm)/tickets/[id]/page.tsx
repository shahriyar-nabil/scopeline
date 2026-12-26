import { NewTicket, TicketPage } from "@/components/ticket-page";

export const metadata = { title: "Ticket" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ project?: string }> };

/** Shows one ticket, or a blank form (optionally for a project) when the id is "new". */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { project } = await searchParams;
  return id === "new" ? <NewTicket projectId={project} /> : <TicketPage key={id} id={id} />;
}
