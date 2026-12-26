import { Suspense } from "react";
import { CompaniesView } from "@/components/companies-view";

export const metadata = { title: "Companies" };

export default function CompaniesPage() {
  return <Suspense><CompaniesView /></Suspense>;
}
