// Each agent's own to-do list.
import crypto from "crypto";
import { LIMITS } from "./limits";
import { readJson, str, update } from "./store";

export type Task = {
  id: string;
  ownerId: string;
  text: string;
  due: string | null; // "YYYY-MM-DD", a calendar day with no time zone
  doneAt: string | null;
  createdAt: string;
};

const TASKS = "tasks.json";
const KEEP_DONE_DAYS = 90;

const day = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;

// Open tasks first by due day (no date last), then the done ones, newest first.
export async function listTasks(ownerId: string) {
  return (await readJson<Task[]>(TASKS, []))
    .filter((t) => t.ownerId === ownerId)
    .sort((a, b) => {
      if (a.doneAt || b.doneAt) return (b.doneAt ?? "~").localeCompare(a.doneAt ?? "~");
      return (a.due ?? "~").localeCompare(b.due ?? "~") || a.createdAt.localeCompare(b.createdAt);
    });
}

export function createTask(ownerId: string, input: Record<string, unknown>) {
  const text = str(input.text, LIMITS.task);
  if (!text) throw new Error("Хийх ажлаа бичнэ үү");
  return update<Task, Task>(TASKS, (rows) => {
    // Old finished tasks are dropped here, so the list can't grow for ever.
    const cutoff = new Date(Date.now() - KEEP_DONE_DAYS * 86_400_000).toISOString();
    const keep = rows.filter((t) => !t.doneAt || t.doneAt >= cutoff);
    const mine = keep.filter((t) => t.ownerId === ownerId && !t.doneAt).length;
    if (mine >= LIMITS.openTasks) throw new Error(`Хамгийн ихдээ ${LIMITS.openTasks} хийх ажил хадгална`);
    const t: Task = { id: crypto.randomUUID(), ownerId, text, due: day(input.due), doneAt: null, createdAt: new Date().toISOString() };
    rows.length = 0;
    for (const r of keep) rows.push(r);
    rows.push(t);
    return t;
  });
}

export function setTaskDone(ownerId: string, id: string, done: boolean) {
  return update<Task, Task | null>(TASKS, (rows) => {
    const t = rows.find((x) => x.id === id && x.ownerId === ownerId);
    if (!t) return null;
    t.doneAt = done ? (t.doneAt ?? new Date().toISOString()) : null;
    return t;
  });
}

export function deleteTask(ownerId: string, id: string) {
  return update<Task, boolean>(TASKS, (rows) => {
    const i = rows.findIndex((x) => x.id === id && x.ownerId === ownerId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
}
