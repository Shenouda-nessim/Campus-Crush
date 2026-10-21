import { LEHIGH, json } from "../_server.js";
import { activatePick, allow, emailHmac, requireStudent } from "../_student.js";

export const runtime = "nodejs";

const DAY = 24 * 60 * 60 * 1000;

// A "waiting pick": save a pick on someone who hasn't joined yet, by their @lehigh.edu email.
// Nothing is ever sent to that person. If they join, the pick becomes real, and it only matters
// if they pick the saver back. The reply is identical whether or not the address belongs to anyone.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  if (!(await db.collection("directory").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  const ref = db.collection("waiting").doc(me.uid);

  // Re-check whether the saved person has joined since (used when the app opens in a new week).
  if (body?.action === "activate") {
    const w = await ref.get();
    if (w.exists && w.data().expiresAt > Date.now()) {
      const idx = await db.collection("emailIndex").doc(w.data().targetHash).get();
      if (idx.exists) await activatePick(db, me.uid, idx.data().uid);
    }
    return json({ ok: true, saved: w.exists && w.data().expiresAt > Date.now() });
  }

  const email = String(body?.email || "").trim().toLowerCase();
  if (!LEHIGH.test(email)) return json({ error: "not-lehigh" }, 400);
  if (email === me.email) return json({ error: "not-yourself" }, 400);

  const now = Date.now();
  const existing = await ref.get();
  if (existing.exists) {
    const d = existing.data();
    if (now - d.changedAt < 7 * DAY) return json({ error: "too-soon" }, 429);
    if ((d.changes || 0) >= 4) return json({ error: "limit" }, 429);
  }
  if (!(await allow(db, `waiting_${me.uid}`, { max: 6, windowMs: DAY }))) return json({ error: "too-many" }, 429);

  const targetHash = emailHmac(email);
  await ref.set({
    targetHash,
    createdAt: existing.exists ? existing.data().createdAt : now,
    changedAt: now,
    changes: (existing.exists ? existing.data().changes || 0 : 0) + 1,
    expiresAt: now + 90 * DAY,
  });

  const idx = await db.collection("emailIndex").doc(targetHash).get();
  if (idx.exists) await activatePick(db, me.uid, idx.data().uid);
  return json({ ok: true });
}
