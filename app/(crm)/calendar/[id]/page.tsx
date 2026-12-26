import { EventPage } from "@/components/event-page";
import { day } from "@/lib/leads";

export const metadata = { title: "Event" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> };

/** Shows one event, or a blank form when the id is "new". */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { date } = await searchParams;
  return <EventPage key={id} id={id} date={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : day()} />;
}
