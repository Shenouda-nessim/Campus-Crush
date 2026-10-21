import { json } from "../_server.js";
import { emailHmac, requireStudent } from "../_student.js";

export const runtime = "nodejs";

async function deleteAll(db, query) {
  const snap = await query.get();
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  if (!snap.empty) await batch.commit();
}

// Permanently deletes the signed-in student's account and everything tied to it.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db, auth } = me.fb;
  const { uid } = me;

  await deleteAll(db, db.collection("picks").where("from", "==", uid));
  await deleteAll(db, db.collection("swaps").where("from", "==", uid));
  await deleteAll(db, db.collection("blocks").where("blocker", "==", uid));
  for (const [col, id] of [
    ["standing", uid], ["waiting", uid], ["limits", `search_${uid}`], ["limits", `waiting_${uid}`],
    ["emailIndex", emailHmac(me.email)], ["directory", uid], ["users", uid],
  ]) {
    await db.collection(col).doc(id).delete();
  }
  await db.runTransaction(async (tx) => {
    const ref = db.collection("meta").doc("stats");
    const s = await tx.get(ref);
    if (s.exists) tx.update(ref, { signups: Math.max(0, (s.data().signups || 1) - 1) });
  });
  await auth.deleteUser(uid).catch(() => {});
  return json({ ok: true });
}
