import { allow, isCollegeEmail, json, requireStudent } from "../_server.js";
import { sameSchool } from "../../schools.js";
import { addPick, blockAsker, blockHinter, clearAlerts, cleanHint, cleanQuestion, declineHint, hideHint, hintInbox, labelPick, getPrefs, listAlerts, listPicks, removePick, reportHint, requestHint, resumePick, sendAnonymousNote, sendHint, setPickHint, setPrefs } from "../_crush.js";
import { isFullName, nameKey } from "../../nameKey.js";
import { DEFAULT_PHRASE, cleanPhrase } from "../../phrases.js";

export const runtime = "nodejs";

const DAY = 24 * 60 * 60 * 1000;
const NAME_PART = /^[\p{L}][\p{L}'’.\-]*$/u;

// Your picks (up to 5 people). Replies to a pick never say whether a person is a member of the app; the name check below
// is the one limited exception, for a single exact full name.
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

  if (body?.action === "prefs") return json(await getPrefs(db, me.uid));
  if (body?.action === "prefs-set") { await setPrefs(db, me.uid, { hideLooks: body.hideLooks === true }); return json({ ok: true }); }

  if (body?.action === "hints") return json(await hintInbox(db, me.uid));
  if (body?.action === "hint-request") {
    const question = cleanQuestion(body.question);
    if (question === null) return json({ error: "bad-question" }, 400);
    const r = await requestHint(db, me.uid, body.id, question);
    if (r.error) return json({ error: r.error }, r.error === "too-many" ? 429 : 400);
    return json({ ok: true });
  }
  if (body?.action === "hint-send") {
    const r = await sendHint(db, me.uid, body.id, { answers: body.answers, text: body.text, answer: body.answer });
    if (r.error) return json({ error: r.error }, 400);
    return json({ ok: true });
  }
  if (body?.action === "hint-decline") { await declineHint(db, me.uid, body.id); return json({ ok: true }); }
  if (body?.action === "hint-hide") { await hideHint(db, me.uid, body.id); return json({ ok: true }); }
  if (body?.action === "hint-block") { await blockHinter(db, me.uid, body.id); return json({ ok: true }); }
  if (body?.action === "hint-report") { await reportHint(db, me.uid, body.id); return json({ ok: true }); }
  if (body?.action === "hint-block-asker") { await blockAsker(db, me.uid, body.id); return json({ ok: true }); }

  if (body?.action === "resume") {
    const r = await resumePick(db, me.uid, body.id);
    if (r.error) return json({ error: r.error }, 400);
    return json({ ok: true, matched: r.matched });
  }

  if (body?.action === "hint-set") {
    const hint = cleanHint(body.hint);
    if (hint === null) return json({ error: "bad-hint" }, 400);
    if (!(await setPickHint(db, me.uid, body.id, hint))) return json({ error: "not-found" }, 400);
    return json({ ok: true });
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
  if (email && !isCollegeEmail(email)) return json({ error: "bad-email" }, 400);
  if (email && !sameSchool(email, me.email)) return json({ error: "other-school" }, 400);   // people can only add someone at their own school
  if (email && email === me.email) return json({ error: "not-yourself" }, 400);
  // phrase: a set phrase (the note), or null / missing to save the pick without telling anyone.
  // (left out entirely = the default phrase, so an older open copy of the app keeps working; null means no note)
  const phrase = body?.phrase === undefined ? DEFAULT_PHRASE : cleanPhrase(body.phrase);
  if (body?.phrase && !phrase) return json({ error: "bad-phrase" }, 400);
  if (!(await allow(db, `crush_${me.uid}`, { max: 30, windowMs: DAY }))) return json({ error: "too-many" }, 429);

  const r = await addPick(db, me.uid, { name, email: email || null, phrase });
  if (r.error) return json({ error: r.error }, 400);
  // A member gets the note as an in-app alert (done inside addPick). Someone who is not a member gets it by email, but only if
  // you gave an email. Nothing about which one happened is ever returned, so the answer is the same every time.
  if (phrase && email && !r.member && !r.duplicate) { try { await sendAnonymousNote(db, me.uid, email, phrase); } catch {} }
  return json({ ok: true, id: r.id, matched: r.matched });
}
