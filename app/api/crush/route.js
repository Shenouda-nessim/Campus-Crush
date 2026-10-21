import { LEHIGH, allow, json, nowMs, requireStudent } from "../_server.js";
import { eligibleThisReveal, saveCrush, sendAnonymousNote, setRecurring, turnOffCrush } from "../_crush.js";
import { isFullName, nameKey } from "../../nameKey.js";

export const runtime = "nodejs";

const DAY = 24 * 60 * 60 * 1000;
const NAME_PART = /^[\p{L}][\p{L}'’.\-]*$/u;

// Your crush. The reply never says whether that person is a member of the app.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  if (!(await db.collection("users").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  const ref = db.collection("crushes").doc(me.uid);

  if (body?.action === "status") {
    const s = await ref.get();
    const d = s.exists ? s.data() : null;
    return json({ active: !!d?.active, recurring: d?.recurring !== false, eligible: eligibleThisReveal(d, nowMs()) });
  }

  if (body?.action === "recurring") {
    await setRecurring(db, me.uid, !!body.value);
    return json({ ok: true });
  }

  if (body?.action === "off") {
    await turnOffCrush(db, me.uid);
    return json({ ok: true });
  }

  // save
  const first = String(body?.first || "").trim();
  const last = String(body?.last || "").trim();
  const name = `${first} ${last}`;
  if (!NAME_PART.test(first) || !NAME_PART.test(last) || !isFullName(nameKey(name))) return json({ error: "bad-name" }, 400);
  const email = String(body?.email || "").trim().toLowerCase();
  if (email && !LEHIGH.test(email)) return json({ error: "bad-email" }, 400);
  if (email && email === me.email) return json({ error: "not-yourself" }, 400);
  if (body?.note && !email) return json({ error: "note-needs-email" }, 400);
  if (!(await allow(db, `crush_${me.uid}`, { max: 10, windowMs: DAY }))) return json({ error: "too-many" }, 429);

  await saveCrush(db, me.uid, { name, email: email || null, recurring: body?.recurring !== false });
  let note = null;
  if (body?.note) note = await sendAnonymousNote(db, me.uid, email);
  return json({ ok: true, note });
}
