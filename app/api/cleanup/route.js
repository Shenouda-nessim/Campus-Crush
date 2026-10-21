import { getAdmin, json } from "../_server.js";
import { currentWeek } from "../_student.js";

export const runtime = "nodejs";

async function purge(query) {
  let total = 0;
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return total;
    const batch = snap.docs[0].ref.firestore.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < 400) return total;
  }
}

// Daily housekeeping (Vercel Cron). Keeps stored data to what is still needed:
// picks from earlier weeks, swaps older than 4 days, and expired waiting picks / login codes.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "forbidden" }, 403);
  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  const { db } = fb;
  const now = Date.now();
  const week = await currentWeek(db);
  const out = {};
  if (week) out.oldPicks = await purge(db.collection("picks").where("week", "!=", week.id));
  out.oldSwaps = await purge(db.collection("swaps").where("createdAt", "<", new Date(now - 4 * 24 * 3600 * 1000)));
  out.expiredWaiting = await purge(db.collection("waiting").where("expiresAt", "<", now));
  out.expiredCodes = await purge(db.collection("authCodes").where("expiresAt", "<", now));
  return json(out);
}
