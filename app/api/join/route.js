import { FieldValue } from "firebase-admin/firestore";
import { allow, bump, emailHmac, emailId, ipOf, json, nowMs, requireStudent } from "../_server.js";
import { linkPending, personalInvite } from "../_crush.js";
import { nameKey } from "../../nameKey.js";
import { weekKey } from "../../schedule.js";
import { TERMS_VERSION } from "../../brand.js";
import { schoolOf, scopedKey } from "../../schools.js";

export const runtime = "nodejs";

// Creates a student's profile. Open to any verified college (.edu) email; each school is its own private pool.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  const name = String(body?.name || "").trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 80 || name.split(" ").length < 2 || !/^[\p{L}][\p{L}'’.\- ]+$/u.test(name)) return json({ error: "bad-name" }, 400);
  // Joining needs the box on the signup page: "I am a college student, I'm 18 or older, and I agree to the Terms and Privacy Policy."
  if (body?.agree !== true) return json({ error: "must-agree" }, 400);
  if (!(await allow(db, `join_${emailId(ipOf(req))}`, { max: 20, windowMs: 60 * 60 * 1000 }))) return json({ error: "too-many" }, 429);

  const userRef = db.collection("users").doc(me.uid);
  if ((await userRef.get()).exists) return json({ ok: true, already: true });

  // Open to every verified college student. A friend’s link (?invite=CODE) is only used to credit them.
  let invitedBy = null;
  const code = String(body?.invite || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length === 8) {
    const ref = db.collection("invites").doc(code);
    invitedBy = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists || !s.data().multi) return null;
      tx.update(ref, { uses: (s.data().uses || 0) + 1 });
      return s.data().by;
    });
  }

  const key = nameKey(name);
  const school = schoolOf(me.email);
  await userRef.set({ name, email: me.email, school, createdAt: nowMs(), invitedBy, agreedAt: nowMs(), termsVersion: TERMS_VERSION });   // proof they confirmed 18+ and accepted the Terms
  await db.collection("directory").doc(me.uid).set({ name, nameKey: scopedKey(school, key) });   // per school
  await db.collection("emailIndex").doc(emailHmac(me.email)).set({ uid: me.uid });
  await db.collection("meta").doc("stats").set(
    { signups: FieldValue.increment(1), weeks: { [weekKey(nowMs())]: FieldValue.increment(1) } },
    { merge: true }
  );
  await bump(db, "joined");
  await personalInvite(db, me.uid, me.email);
  await linkPending(db, me.uid, me.email, name);
  return json({ ok: true });
}
