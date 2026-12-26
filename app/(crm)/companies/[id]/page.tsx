import { CompanyPage } from "@/components/company-page";

export const metadata = { title: "Company" };

/** Shows one company, or a blank form when the id is "new". */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CompanyPage key={id} id={id} />;
}
