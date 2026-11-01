import { FieldValue } from "firebase-admin/firestore";
import { emailHmac, json, requireStudent } from "../_server.js";
import { clearAlerts, purge } from "../_crush.js";
import { weekKey } from "../../schedule.js";

export const runtime = "nodejs";

// Permanently deletes the signed-in student's account and everything tied to it.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db, auth } = me.fb;
  const { uid } = me;

  const user = await db.collection("users").doc(uid).get();
  await purge(db.collection("matches").where("members", "array-contains", uid));
  await purge(db.collection("blocks").where("blocker", "==", uid));
  await purge(db.collection("invites").where("by", "==", uid).where("used", "==", false));
  await purge(db.collection("picks").where("from", "==", uid));
  await clearAlerts(db, uid);
  await purge(db.collection("hintRequests").where("crush", "==", uid));
  await purge(db.collection("hintRequests").where("picker", "==", uid));
  // Anyone whose saved pick pointed at this account is simply left waiting again.
  const pointing = await db.collection("picks").where("toUid", "==", uid).get();
  for (const d of pointing.docs) await d.ref.update({ toUid: null });
  for (const [col, id] of [
    ["crushes", uid], ["eventEntries", uid], ["pushSubs", uid], ["emailIndex", emailHmac(me.email)], ["directory", uid], ["users", uid],
    ["limits", `crush_${uid}`], ["limits", `pick_week_${uid}`], ["limits", `note_week_${uid}`], ["limits", `note_total_${uid}`],
    ["limits", `namecheck_${uid}`], ["limits", `hintreq_${uid}`], ["limits", `hintmail_${uid}`],
  ]) {
    await db.collection(col).doc(id).delete();
  }
  if (user.exists) {
    await db.collection("meta").doc("stats").set({ signups: FieldValue.increment(-1) }, { merge: true });
  }
  await auth.deleteUser(uid).catch(() => {});
  return json({ ok: true, weekKey: weekKey() });
}
