import { TimePage } from "@/components/time-page";

export const metadata = { title: "Time entry" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TimePage key={id} id={id} />;
}
