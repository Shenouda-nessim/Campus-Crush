import { FieldValue } from "firebase-admin/firestore";
import { allow, emailHmac, emailId, ipOf, json, nowMs, requireStudent } from "../_server.js";
import { isFounder, linkPending, personalInvite } from "../_crush.js";
import { nameKey } from "../../nameKey.js";
import { weekKey } from "../../schedule.js";

export const runtime = "nodejs";

// Creates a student's profile. Invite-only: you need a code from a friend (the founder skips this).
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  const name = String(body?.name || "").trim().replace(/\s+/g, " ");
  const phone = String(body?.phone || "").trim();
  if (name.length < 3 || name.length > 80 || name.split(" ").length < 2 || !/^[\p{L}][\p{L}'’.\- ]+$/u.test(name)) return json({ error: "bad-name" }, 400);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return json({ error: "bad-phone" }, 400);
  if (!(await allow(db, `join_${emailId(ipOf(req))}`, { max: 20, windowMs: 60 * 60 * 1000 }))) return json({ error: "too-many" }, 429);

  const userRef = db.collection("users").doc(me.uid);
  if ((await userRef.get()).exists) return json({ ok: true, already: true });

  let invitedBy = null;
  if (!isFounder(me.email)) {
    const code = String(body?.invite || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 8) return json({ error: "invite-required" }, 400);
    const ref = db.collection("invites").doc(code);
    const result = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) return null;
      const d = s.data();
      if (d.multi) {
        if ((d.uses || 0) >= d.max) return null;
        tx.update(ref, { uses: (d.uses || 0) + 1 });
        return d.by;
      }
      if (d.used) return null;
      tx.update(ref, { used: true, usedBy: me.uid });
      return d.by;
    });
    if (!result) return json({ error: "invite-invalid" }, 400);
    invitedBy = result;
  }

  const key = nameKey(name);
  await userRef.set({ name, email: me.email, phone, createdAt: nowMs(), invitedBy });
  await db.collection("directory").doc(me.uid).set({ name, nameKey: key });
  await db.collection("emailIndex").doc(emailHmac(me.email)).set({ uid: me.uid });
  await db.collection("meta").doc("stats").set(
    { signups: FieldValue.increment(1), weeks: { [weekKey(nowMs())]: FieldValue.increment(1) } },
    { merge: true }
  );
  await personalInvite(db, me.uid, me.email);
  await linkPending(db, me.uid, me.email, name);
  return json({ ok: true });
}
