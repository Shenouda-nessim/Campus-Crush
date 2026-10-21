import { json } from "../_server.js";
import { isBlockedEither, requireStudent } from "../_student.js";
import { isFullName, nameKey } from "../../nameKey.js";

export const runtime = "nodejs";

const DAY = 24 * 60 * 60 * 1000;

// Exact full-name search ("is your crush on LUMATCH?"). Never lists anyone, and it is rate limited
// so it can't be used to work through a list of names.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db, auth } = me.fb;

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  const key = nameKey(body?.name);
  if (!isFullName(key)) return json({ results: [], tooShort: true });

  // Only joined students can search.
  if (!(await db.collection("directory").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);

  const limRef = db.collection("limits").doc(`search_${me.uid}`);
  const now = Date.now();
  const gate = await db.runTransaction(async (tx) => {
    const s = await tx.get(limRef);
    const d = s.exists ? s.data() : { day: 0, count: 0, misses: 0, cooldownUntil: 0 };
    const sameDay = now - d.day < DAY;
    const count = sameDay ? d.count : 0;
    if (d.cooldownUntil > now) return { ok: false, reason: "cooldown" };
    if (count >= 10) return { ok: false, reason: "daily-limit" };
    tx.set(limRef, { day: sameDay ? d.day : now, count: count + 1, misses: d.misses || 0, cooldownUntil: 0 });
    return { ok: true };
  });
  if (!gate.ok) return json({ error: gate.reason }, 429);

  const snap = await db.collection("directory").where("nameKey", "==", key).limit(5).get();
  const results = [];
  for (const d of snap.docs) {
    if (d.id === me.uid) continue;
    if (await isBlockedEither(db, me.uid, d.id)) continue;
    let handle = "";
    try { handle = (await auth.getUser(d.id)).email.split("@")[0]; } catch {}
    results.push({ uid: d.id, name: d.data().name, classYear: d.data().classYear, handle });
  }

  // Five misses in a row earns a one-hour cooldown.
  await db.runTransaction(async (tx) => {
    const s = await tx.get(limRef);
    const d = s.data();
    const misses = results.length ? 0 : (d.misses || 0) + 1;
    tx.update(limRef, misses >= 5 ? { misses: 0, cooldownUntil: now + 60 * 60 * 1000 } : { misses });
  });

  return json({ results });
}
