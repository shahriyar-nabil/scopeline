import type { Metadata } from "next";
import { CustomerQuote } from "@/components/customer-quote";

export const metadata: Metadata = { title: { absolute: "Your proposal" }, description: "", robots: { index: false }, referrer: "no-referrer" };

/** The page a customer opens from their proposal email. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <CustomerQuote token={(await params).token} />;
}
