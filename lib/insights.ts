// Extra per-agent data behind the overview page: monthly goal, personal to-do list,
// and how many times each public listing page (/p/<id>) was opened.
import crypto from "crypto";
import { isoOrNull, num, readJson, str, update } from "./store";

// ---- Monthly commission goal ------------------------------------------------------

type Goal = { ownerId: string; monthlyCommission: number | null };

export async function getGoal(ownerId: string) {
  const rows = await readJson<Goal[]>("goals.json", []);
  return rows.find((g) => g.ownerId === ownerId)?.monthlyCommission ?? null;
}

export function setGoal(ownerId: string, value: unknown) {
  const monthlyCommission = num(value);
  return update<Goal, number | null>("goals.json", (rows) => {
    const row = rows.find((g) => g.ownerId === ownerId);
    if (row) row.monthlyCommission = monthlyCommission;
    else rows.push({ ownerId, monthlyCommission });
    return monthlyCommission;
  });
}

// ---- To-do list -------------------------------------------------------------------

export type Task = {
  id: string;
  ownerId: string;
  text: string;
  due: string | null; // ISO date-time
  done: boolean;
  doneAt: string | null;
  createdAt: string;
};

export async function listTasks(ownerId: string) {
  const rows = await readJson<Task[]>("tasks.json", []);
  return rows
    .filter((t) => t.ownerId === ownerId)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? "9").localeCompare(b.due ?? "9") || b.createdAt.localeCompare(a.createdAt));
}

export function createTask(ownerId: string, input: Record<string, unknown>) {
  const text = str(input.text, 200);
  if (!text) throw new Error("Хийх зүйлээ бичнэ үү");
  const task: Task = {
    id: crypto.randomUUID(),
    ownerId,
    text,
    due: isoOrNull(input.due),
    done: false,
    doneAt: null,
    createdAt: new Date().toISOString(),
  };
  return update<Task, Task>("tasks.json", (rows) => {
    rows.push(task);
    return task;
  });
}

export function updateTask(ownerId: string, id: string, input: Record<string, unknown>) {
  return update<Task, Task | null>("tasks.json", (rows) => {
    const t = rows.find((x) => x.id === id && x.ownerId === ownerId);
    if (!t) return null;
    if ("text" in input) t.text = str(input.text, 200) || t.text;
    if ("due" in input) t.due = isoOrNull(input.due);
    if ("done" in input) {
      t.done = input.done === true;
      t.doneAt = t.done ? new Date().toISOString() : null;
    }
    return t;
  });
}

export function deleteTask(ownerId: string, id: string) {
  return update<Task, boolean>("tasks.json", (rows) => {
    const i = rows.findIndex((x) => x.id === id && x.ownerId === ownerId);
    if (i < 0) return false;
    rows.splice(i, 1);
    return true;
  });
}

// ---- Public page views ------------------------------------------------------------

type ViewRow = { listingId: string; day: string; n: number }; // day = YYYY-MM-DD (UTC)

export function countView(listingId: string) {
  const day = new Date().toISOString().slice(0, 10);
  return update<ViewRow, void>("views.json", (rows) => {
    const row = rows.find((r) => r.listingId === listingId && r.day === day);
    if (row) row.n += 1;
    else rows.push({ listingId, day, n: 1 });
  });
}

// listingId → { total, week }
export async function viewStats(listingIds: string[]) {
  const ids = new Set(listingIds);
  const weekAgo = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const out: Record<string, { total: number; week: number }> = {};
  for (const id of listingIds) out[id] = { total: 0, week: 0 };
  for (const r of await readJson<ViewRow[]>("views.json", [])) {
    if (!ids.has(r.listingId)) continue;
    out[r.listingId].total += r.n;
    if (r.day >= weekAgo) out[r.listingId].week += r.n;
  }
  return out;
}
