import { json, requireStudent } from "../_server.js";
import { personalInvite } from "../_crush.js";

export const runtime = "nodejs";

// The student's personal invite code: one reusable code to send to as many friends as they like.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  if (!(await db.collection("users").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);
  return json(await personalInvite(db, me.uid, me.email));
}
