import type { Metadata } from "next";
import { ClientView } from "@/components/client-view";

export const metadata: Metadata = { title: { absolute: "Your project" }, description: "", robots: { index: false }, referrer: "no-referrer" };

/** The private page where a client follows their project. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <ClientView token={(await params).token} />;
}
