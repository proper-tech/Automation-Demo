// Each agent's own to-do list.
import crypto from "crypto";
import { LIMITS } from "./limits";
import { query, type Row, toObject, tx } from "./db";
import { str } from "./input";

export type Task = {
  id: string;
  ownerId: string;
  text: string;
  due: string | null; // "YYYY-MM-DD", a calendar day with no time zone
  doneAt: string | null;
  createdAt: string;
};

// due is read as text: a date column would come back as a moment in time.
const COLUMNS = `id, owner_id, text, due::text AS due, done_at, created_at`;
const fromRow = (r: Row) => toObject<Task>(r);
const KEEP_DONE_DAYS = 90;

const day = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : null;

// Open tasks first by due day (no date last), then the done ones, newest first.
export async function listTasks(ownerId: string) {
  const rows = await query(
    `SELECT ${COLUMNS} FROM tasks WHERE owner_id = $1
     ORDER BY done_at IS NOT NULL, done_at DESC, tasks.due ASC NULLS LAST, created_at, id`,
    [ownerId],
  );
  return rows.map(fromRow);
}

export async function createTask(ownerId: string, input: Record<string, unknown>) {
  const text = str(input.text, LIMITS.task);
  if (!text) throw new Error("Хийх ажлаа бичнэ үү");
  return tx(async (q) => {
    // Old finished tasks are dropped here, so the list can't grow for ever.
    await q(`DELETE FROM tasks WHERE owner_id = $1 AND done_at < $2`, [ownerId, new Date(Date.now() - KEEP_DONE_DAYS * 86_400_000).toISOString()]);
    const [{ count }] = await q(`SELECT count(*)::int AS count FROM tasks WHERE owner_id = $1 AND done_at IS NULL`, [ownerId]);
    if (count >= LIMITS.openTasks) throw new Error(`Хамгийн ихдээ ${LIMITS.openTasks} хийх ажил хадгална`);
    const rows = await q(
      `INSERT INTO tasks (id, owner_id, text, due, created_at) VALUES ($1, $2, $3, $4::text::date, $5) RETURNING ${COLUMNS}`,
      [crypto.randomUUID(), ownerId, text, day(input.due), new Date().toISOString()],
    );
    return fromRow(rows[0]);
  });
}

export async function setTaskDone(ownerId: string, id: string, done: boolean) {
  const rows = await query(
    `UPDATE tasks SET done_at = CASE WHEN $3::boolean THEN COALESCE(done_at, now()) END WHERE id = $1 AND owner_id = $2 RETURNING ${COLUMNS}`,
    [id, ownerId, done],
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function deleteTask(ownerId: string, id: string) {
  return (await query(`DELETE FROM tasks WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, ownerId])).length > 0;
}
