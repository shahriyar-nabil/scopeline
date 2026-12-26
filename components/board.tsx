"use client";

import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, rectIntersection, TouchSensor,
  useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Skeleton } from "./ui";

const COLUMN_STEP = 288; // column width plus gap, in px

const collision: CollisionDetection = (args) => (args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args));
const byColumn: KeyboardCoordinateGetter = (event, { currentCoordinates: at }) => {
  // Without this the browser also scrolls the board, which cancels the move.
  if (event.code.startsWith("Arrow")) event.preventDefault();
  if (event.code === "ArrowRight") return { ...at, x: at.x + COLUMN_STEP };
  if (event.code === "ArrowLeft") return { ...at, x: at.x - COLUMN_STEP };
};

type Item = { id: string };
type Props<T extends Item, C extends string> = {
  id: string; title: string; hint: string;
  columns: { id: C; label: string; color: string }[];
  /** Undefined while loading. Columns keep the order given here. */
  items?: T[];
  columnOf: (item: T) => C;
  nameOf: (item: T) => string;
  onMove: (id: string, to: C) => Promise<void>;
  /** A line under each column's heading. */
  summary?: (items: T[]) => React.ReactNode;
  renderCard: (item: T) => React.ReactNode;
  /** Filters and buttons beside the page title. */
  actions?: React.ReactNode;
};

/** A full page of columns whose cards can be dragged with a mouse, finger or keyboard. */
export function Board<T extends Item, C extends string>({ id, title, hint, columns, items, columnOf, nameOf, onMove, summary, renderCard, actions }: Props<T, C>) {
  const [dragging, setDragging] = useState<string>();
  const [problem, setProblem] = useState("");
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: byColumn, scrollBehavior: "auto" }),
  );
  const find = (itemId: string | number) => items?.find((i) => i.id === itemId);
  const active = dragging && find(dragging);
  const name = (itemId: string | number) => { const item = find(itemId); return item ? nameOf(item) : "Card"; };
  const columnName = (over: { id: string | number } | null) => columns.find((c) => c.id === over?.id)?.label ?? "no column";

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 px-4 pb-4 pt-5 lg:px-8">
        <div className="mr-auto"><h1 className="text-2xl font-semibold">{title}</h1><p className="text-muted">{hint}</p></div>
        {actions}
        {problem && <p role="alert" className="w-full text-danger">{problem}</p>}
      </div>
      <DndContext id={id} sensors={sensors} collisionDetection={collision}
        accessibility={{
          screenReaderInstructions: { draggable: "Press space to pick up, left and right arrows to change column, space to drop, escape to cancel." },
          announcements: {
            onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
            onDragOver: ({ active, over }) => `${name(active.id)} is over ${columnName(over)}.`,
            onDragEnd: ({ active, over }) => `${name(active.id)} dropped on ${columnName(over)}.`,
            onDragCancel: ({ active }) => `Cancelled. ${name(active.id)} was not moved.`,
          },
        }}
        onDragStart={(e) => { setProblem(""); setDragging(String(e.active.id)); }}
        onDragCancel={() => setDragging(undefined)}
        onDragEnd={({ active, over }) => {
          setDragging(undefined);
          if (over) onMove(String(active.id), over.id as C).catch((e: Error) => setProblem(`Couldn’t move ${name(active.id)}: ${e.message}`));
        }}>
        {/* relative, so visually hidden text is clipped here too and can't widen the page */}
        <div className="relative flex flex-1 gap-4 overflow-auto px-4 pb-6 lg:px-8">
          {columns.map((column, i) => {
            const inColumn = items?.filter((item) => columnOf(item) === column.id);
            return (
              <Column key={column.id} {...column} index={i} count={inColumn?.length} summary={summary?.(inColumn ?? [])}>
                {inColumn ? inColumn.map((item, n) => <Card key={item.id} id={item.id} name={nameOf(item)} index={i + n}>{renderCard(item)}</Card>) : [0, 1].map((n) => <Skeleton key={n} className="mb-2 h-28" />)}
              </Column>
            );
          })}
        </div>
        <DragOverlay>
          {active && (
            <motion.div initial={{ rotate: 0, scale: 1 }} animate={{ rotate: 1, scale: 1.02 }} className="cursor-grabbing rounded-lg border border-line bg-panel p-3 shadow-xl">{renderCard(active)}</motion.div>
          )}
        </DragOverlay>
      </DndContext>
    </main>
  );
}

function Column({ id, label, color, index, count, summary, children }: { id: string; label: string; color: string; index: number; count?: number; summary?: React.ReactNode; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <motion.section ref={setNodeRef} aria-label={label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.4 }} className="flex w-68 shrink-0 flex-col">
      <div className="border-t-2 pb-3 pt-3" style={{ borderColor: color }}>
        <div className="flex justify-between font-semibold"><h2>{label}</h2><span className="tabular-nums">{count}</span></div>
        {summary && <div className="text-sm text-muted">{summary}</div>}
      </div>
      <ul className={`flex-1 rounded-xl p-1 outline-2 -outline-offset-2 outline-dashed transition-colors duration-200 ${isOver ? "bg-pick outline-brand" : "outline-transparent"}`}>
        {children}
        {count === 0 && <li className="p-3 text-sm text-muted">Nothing here yet.</li>}
      </ul>
    </motion.section>
  );
}

function Card({ id, name, index, children }: { id: string; name: string; index: number; children: React.ReactNode }) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id });
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 14 }} animate={{ opacity: isDragging ? 0.35 : 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 34, opacity: { duration: 0.25, delay: isDragging ? 0 : Math.min(index * 0.03, 0.3) } }}
      className="mb-2">
      <div ref={setNodeRef} {...listeners} className="relative cursor-grab touch-manipulation select-none rounded-lg border border-line bg-panel p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
        {children}
        <button ref={setActivatorNodeRef} {...attributes} aria-label={`Move ${name}`} className="absolute right-2 top-3 grid size-7 cursor-grab place-items-center rounded text-muted hover:bg-page">
          <GripVertical size={16} />
        </button>
      </div>
    </motion.li>
  );
}
