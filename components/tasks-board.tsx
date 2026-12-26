"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { day, shortDate } from "@/lib/leads";
import { isLate, PRIORITIES, TASK_STATUSES, type Task, type TaskStatus } from "@/lib/work";
import { Board } from "./board";
import { useCrm } from "./crm-provider";
import { LoadError, Owner, OwnerFilter, ownedBy } from "./ui";

const columns = (Object.keys(TASK_STATUSES) as TaskStatus[]).map((id) => ({ id, ...TASK_STATUSES[id] }));
const urgency = Object.keys(PRIORITIES);

export const TasksBoard = () => <Suspense><Tasks /></Suspense>;

function Tasks() {
  const { tasks, projects, error, patch } = useCrm();
  const router = useRouter();
  const project = useSearchParams().get("project") ?? ""; // In the address, so a project's board can be linked to.
  const [person, setPerson] = useState("");
  if (error) return <LoadError />;
  const today = day();
  const lateCount = (list: Task[]) => list.filter((t) => isLate(t.due, t.status === "done", today)).length;
  return (
    <Board id="tasks" title="Tasks" hint="Drag a card when the work moves on." columns={columns}
      items={projects && tasks?.filter((t) => (!project || t.project_id === project) && ownedBy(t.assignee_id, person))
        .sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9") || urgency.indexOf(a.priority) - urgency.indexOf(b.priority))}
      columnOf={(t) => t.status} nameOf={(t) => t.title} onMove={(id, status) => patch("tasks", id, { status })}
      summary={(list) => (lateCount(list) ? <span className="text-danger">{lateCount(list)} late</span> : list.length && list.every((t) => t.status === "done") ? "Finished" : "None late")}
      renderCard={(t) => <TaskCard task={t} today={today} />}
      actions={<>
        <select aria-label="Filter by project" value={project} onChange={(e) => router.replace(e.target.value ? `/tasks?project=${e.target.value}` : "/tasks")} className="field mt-0 w-52">
          <option value="">All projects</option>{projects?.filter((p) => p.status !== "done" || p.id === project).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <OwnerFilter value={person} onChange={setPerson} mine="My tasks" />
        <Link href={project ? `/tasks/new?project=${project}` : "/tasks/new"} className="btn btn-main"><Plus size={16} />Add task</Link>
      </>} />
  );
}

function TaskCard({ task, today }: { task: Task; today: string }) {
  const { projects } = useCrm();
  const done = task.status === "done";
  return (
    <>
      <div className="pr-7">
        <Link href={`/tasks/${task.id}`} draggable={false} className="line-clamp-2 break-words font-semibold hover:underline">{task.title}</Link>
        <p className="mt-0.5 truncate text-sm text-muted">{projects?.find((p) => p.id === task.project_id)?.name ?? "No project"}</p>
      </div>
      {task.priority === "high" && !done && <p className="mt-2 text-sm text-danger">High priority</p>}
      <div className="mt-3 flex justify-between gap-2 border-t border-line pt-2 text-sm text-muted">
        <span className={isLate(task.due, done, today) ? "font-medium text-danger" : ""}>{task.due ? `Due ${shortDate(task.due)}` : "No due date"}</span><Owner id={task.assignee_id} />
      </div>
    </>
  );
}
