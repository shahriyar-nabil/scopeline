import { ProjectEditor } from "@/components/project-form";
import { ProjectPage } from "@/components/project-page";

export const metadata = { title: "Project" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ lead?: string }> };

/** Shows one project, or a blank form (optionally for a won lead) when the id is "new". */
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { lead } = await searchParams;
  return id === "new" ? <ProjectEditor leadId={lead} /> : <ProjectPage key={id} id={id} />;
}
