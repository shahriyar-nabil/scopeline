import { Suspense } from "react";
import { LeadsView } from "@/components/leads-view";

export const metadata = { title: "Leads" };

export default function LeadsPage() {
  return <Suspense><LeadsView /></Suspense>;
}
