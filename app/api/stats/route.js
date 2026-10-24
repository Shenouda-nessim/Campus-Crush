import { json, nowMs, requireStudent } from "../_server.js";

export const runtime = "nodejs";

// Organizers only (same account IDs as the event page). Counts only: no names, no emails, nothing personal.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const admins = (process.env.EVENT_ADMIN_UIDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admins.includes(me.uid)) return json({ error: "not-admin", uid: me.uid }, 403);
  const { db } = me.fb;
  const [funnel, stats] = await Promise.all([db.collection("meta").doc("funnel").get(), db.collection("meta").doc("stats").get()]);
  return json({ now: nowMs(), funnel: funnel.data() || { days: {}, totals: {} }, signups: stats.data()?.signups || 0 });
}
