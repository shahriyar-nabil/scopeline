import type { Metadata } from "next";
import { EnquiryPage } from "@/components/enquiry-page";

export const metadata: Metadata = { title: { absolute: "Get in touch" }, description: "", robots: { index: false } };

/** The public enquiry form, opened as a link or shown inside the business's own website. */
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  return <EnquiryPage formKey={(await params).key} />;
}
