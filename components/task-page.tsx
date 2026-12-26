"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { PRIORITIES, TASK_STATUSES, type Priority, type TaskStatus } from "@/lib/work";
import { useCrm } from "./crm-provider";
import { RecordForm, RecordPage, type Field } from "./record-page";

export function TaskPage({ id, projectId }: { id: string; projectId?: string }) {
  const { tasks, projects, members, me, save, remove } = useCrm();
  const router = useRouter();
  const isNew = id === "new";
  const task = tasks?.find((t) => t.id === id);
  const project = projects?.find((p) => p.id === (task ? task.project_id : projectId));
  const board = project ? `/tasks?project=${project.id}` : "/tasks";
  const fields: Field[] = [
    { key: "title", label: "What needs doing", required: true },
    { key: "project_id", label: "Project", options: [["", "No project"], ...(projects ?? []).map((p): [string, string] => [p.id, p.name])] },
    { key: "status", label: "Status", options: Object.entries(TASK_STATUSES).map(([k, { label }]) => [k, label]) },
    { key: "priority", label: "Priority", options: Object.entries(PRIORITIES) },
    { key: "assignee_id", label: "Person", options: [["", "Unassigned"], ...(members ?? []).map((m): [string, string] => [m.id, m.name])] },
    { key: "due", label: "Due date", type: "date" },
    { key: "notes", label: "Notes", type: "textarea" },
  ];
  return (
    <RecordPage title={task?.title ?? "New task"} back={{ href: "/tasks", label: "tasks" }} state={!tasks || !projects || !me ? "loading" : task || isNew ? "ready" : "missing"}
      subtitle={project && <>Part of <Link href={`/projects/${project.id}`} className="text-brand hover:underline">{project.name}</Link></>}>
      <div className="mt-6">
        <RecordForm fields={fields} isNew={isNew} addLabel="Add task" cancelHref={board}
          initial={{ title: task?.title ?? "", project_id: task?.project_id ?? project?.id ?? "", status: task?.status ?? "todo", priority: task?.priority ?? "normal", assignee_id: (task ? task.assignee_id : me?.id) ?? "", due: task?.due ?? "", notes: task?.notes ?? "" }}
          onSave={async (v) => {
            await save("tasks", task?.id, { title: v.title, project_id: v.project_id || null, status: v.status as TaskStatus, priority: v.priority as Priority, assignee_id: v.assignee_id || null, due: v.due || null, notes: v.notes });
            if (isNew) router.replace(v.project_id ? `/tasks?project=${v.project_id}` : "/tasks");
          }}
          onDelete={task && (async () => { await remove("tasks", task.id); router.replace(board); })} />
      </div>
    </RecordPage>
  );
}
