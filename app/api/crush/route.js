import { LEHIGH, allow, json, requireStudent } from "../_server.js";
import { addPick, clearAlerts, cleanHint, labelPick, listAlerts, listPicks, removePick, resumePick, sendAnonymousNote } from "../_crush.js";
import { isFullName, nameKey } from "../../nameKey.js";

export const runtime = "nodejs";

const DAY = 24 * 60 * 60 * 1000;
const NAME_PART = /^[\p{L}][\p{L}'’.\-]*$/u;

// Your picks (up to 5 people). Replies never say whether a person is a member of the app.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  if (!(await db.collection("users").doc(me.uid).get()).exists) return json({ error: "join-first" }, 403);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }

  if (body?.action === "list") return json(await listPicks(db, me.uid));

  if (body?.action === "alerts") return json(await listAlerts(db, me.uid));
  if (body?.action === "alerts-clear") { await clearAlerts(db, me.uid); return json({ ok: true }); }

  if (body?.action === "resume") {
    const r = await resumePick(db, me.uid, body.id);
    if (r.error) return json({ error: r.error }, 400);
    return json({ ok: true, matched: r.matched });
  }

  if (body?.action === "label") {
    const n = String(body.name || "").trim();
    if (n && n.length <= 80) await labelPick(db, me.uid, body.id, n);
    return json({ ok: true });
  }

  if (body?.action === "remove") {
    await removePick(db, me.uid, body.id);
    return json({ ok: true });
  }

  // add
  const first = String(body?.first || "").trim();
  const last = String(body?.last || "").trim();
  const name = `${first} ${last}`;
  if (!NAME_PART.test(first) || !NAME_PART.test(last) || !isFullName(nameKey(name))) return json({ error: "bad-name" }, 400);
  const email = String(body?.email || "").trim().toLowerCase();
  if (email && !LEHIGH.test(email)) return json({ error: "bad-email" }, 400);
  if (email && email === me.email) return json({ error: "not-yourself" }, 400);
  if (body?.note && !email) return json({ error: "note-needs-email" }, 400);
  const hint = body?.note ? cleanHint(body?.hint) : "";
  if (hint === null) return json({ error: "bad-hint" }, 400);
  if (!(await allow(db, `crush_${me.uid}`, { max: 30, windowMs: DAY }))) return json({ error: "too-many" }, 429);

  const r = await addPick(db, me.uid, { name, email: email || null });
  if (r.error) return json({ error: r.error }, 400);
  let note = null;
  if (body?.note) note = await sendAnonymousNote(db, me.uid, email, hint);
  return json({ ok: true, note, id: r.id, matched: r.matched });
}
