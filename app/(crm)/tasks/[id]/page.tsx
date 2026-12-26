import { TaskPage } from "@/components/task-page";

export const metadata = { title: "Task" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ project?: string }> };

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { project } = await searchParams;
  return <TaskPage key={id} id={id} projectId={project} />;
}
