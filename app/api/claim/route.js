import { json } from "../_server.js";
import { activatePick, emailHmac, requireStudent } from "../_student.js";
import { nameKey } from "../../nameKey.js";

export const runtime = "nodejs";

// Called after sign-up and when the app opens. Safe to repeat. It:
//  1. makes the student findable by exact name (adds the search key),
//  2. records a one-way hash of their email so a saved pick can find them,
//  3. silently turns any saved picks that were waiting for them into real picks.
// It shows the student nothing about who saved them.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;

  const user = await db.collection("users").doc(me.uid).get();
  if (!user.exists) return json({ ok: true, member: false });

  await db.collection("directory").doc(me.uid).set({ nameKey: nameKey(user.data().name) }, { merge: true });
  const h = emailHmac(me.email);
  await db.collection("emailIndex").doc(h).set({ uid: me.uid });

  const waiting = await db.collection("waiting").where("targetHash", "==", h).get();
  for (const w of waiting.docs) {
    if (w.data().expiresAt > Date.now()) await activatePick(db, w.id, me.uid);
  }
  return json({ ok: true, member: true });
}
