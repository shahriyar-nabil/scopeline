import { ProjectEditor } from "@/components/project-form";

export const metadata = { title: "Edit project" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectEditor key={id} id={id} />;
}
