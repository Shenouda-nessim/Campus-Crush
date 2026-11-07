import { json, nowMs, requireStudent } from "../_server.js";
import { buildNetwork } from "../_nudge.js";

export const runtime = "nodejs";

// Organizers only (same account IDs as the event page). Counts only: no names, no emails, nothing personal.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const admins = (process.env.EVENT_ADMIN_UIDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admins.includes(me.uid)) return json({ error: "not-admin", uid: me.uid }, 403);
  const { db } = me.fb;
  const [funnel, stats] = await Promise.all([db.collection("meta").doc("funnel").get(), db.collection("meta").doc("stats").get()]);
  // Notifications on: users with at least one saved device. A count only, never who.
  const subs = await db.collection("pushSubs").get();
  const notificationsOn = subs.docs.filter((d) => Object.keys(d.data().subs || {}).length > 0).length;
  // Who picked whom, as anonymous "Person N" numbers reshuffled on every request (see buildNetwork).
  const network = await buildNetwork(db);
  return json({ now: nowMs(), funnel: funnel.data() || { days: {}, totals: {} }, signups: stats.data()?.signups || 0, notificationsOn, network });
}
