import { allow, emailHmac, json, mailConfigured, nowMs, pushConfigured, pushToUser, requireStudent, sendMail, unsubHeaders, unsubUrl, eventChosenEmail } from "../_server.js";
import { BRAND } from "../../brand.js";
import { EVENT, eventOpen } from "../../event/config.js";

export const runtime = "nodejs";

const admins = () => (process.env.EVENT_ADMIN_UIDS || "").split(",").map((s) => s.trim()).filter(Boolean);

// The optional "date with Dev" event. Entering is its own opt-in step, separate from anyone's picks (which stay
// private). Organizers see entrants' names only, and the contact details of whoever they choose.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  const user = await db.collection("users").doc(me.uid).get();
  if (!user.exists) return json({ error: "join-first" }, 403);
  let body = {};
  try { body = await req.json(); } catch {}
  const now = nowMs();
  const ref = db.collection("eventEntries").doc(me.uid);

  if (body.action === "status") {
    const e = await ref.get();
    return json({ on: EVENT.on, open: eventOpen(now), entered: e.exists, chosen: !!e.data()?.chosen });
  }

  if (body.action === "enter") {
    if (!eventOpen(now)) return json({ error: "closed" }, 400);
    if (body.consent !== true) return json({ error: "consent-needed" }, 400);
    if (!(await allow(db, `event_${me.uid}`, { max: 10, windowMs: 24 * 3600 * 1000 }))) return json({ error: "too-many" }, 429);
    if (!(await ref.get()).exists) await ref.set({ name: user.data().name, enteredAt: now, chosen: false });
    return json({ ok: true });
  }

  if (body.action === "withdraw") {
    await ref.delete();
    return json({ ok: true });
  }

  // ---- organizers only ----
  if (!admins().includes(me.uid)) return json({ error: "not-admin", uid: me.uid }, 403);

  if (body.action === "admin-list") {
    const snap = await db.collection("eventEntries").get();
    const entries = snap.docs.map((d) => ({ id: d.id, name: d.data().name, enteredAt: d.data().enteredAt, chosen: !!d.data().chosen }));
    entries.sort((a, b) => a.enteredAt - b.enteredAt);
    return json({ entries, closesAt: EVENT.closesAt });
  }

  if (body.action === "admin-choose") {
    const target = String(body.id || "");
    const entry = await db.collection("eventEntries").doc(target).get();
    if (!entry.exists) return json({ error: "not-found" }, 404);
    const chosen = body.chosen !== false;
    await entry.ref.update({ chosen });
    const u = (await db.collection("users").doc(target).get()).data() || {};
    if (chosen) await notifyChosen(db, target, u.email);
    // Contact details are shown to organizers only for the person they chose.
    return json({ ok: true, contact: chosen ? { name: u.name || "", phone: u.phone || "", email: u.email || "" } : null });
  }

  return json({ error: "bad-request" }, 400);
}

async function notifyChosen(db, uid, email) {
  try {
    if (pushConfigured()) await pushToUser(db, uid, { title: "You were chosen", body: `Open ${BRAND} for news about the event.`, url: "/pick" });
    if (!email || !mailConfigured()) return;
    if ((await db.collection("suppress").doc(emailHmac(email)).get()).exists) return;
    const unsub = unsubUrl(email);
    await sendMail({ to: email, ...eventChosenEmail(unsub), headers: unsubHeaders(unsub) });
  } catch {}
}
