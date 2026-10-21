import { json, requireStudent } from "../_server.js";
import { makeInvites } from "../_crush.js";

export const runtime = "nodejs";

// The student's invite codes (created on first request for members who don't have any yet).
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  if (!(await db.collection("users").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);
  let snap = await db.collection("invites").where("by", "==", me.uid).get();
  if (snap.empty) {
    await makeInvites(db, me.uid, me.email);
    snap = await db.collection("invites").where("by", "==", me.uid).get();
  }
  const codes = snap.docs.map((d) => ({ code: d.id, used: !!d.data().used })).sort((a, b) => a.used - b.used);
  return json({ codes });
}
