import { emailId, json, pushConfigured, requireStudent } from "../_server.js";

export const runtime = "nodejs";

// Turns notifications on or off for one of the student's devices.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  let body = {};
  try { body = await req.json(); } catch {}
  const ref = db.collection("pushSubs").doc(me.uid);

  if (body.action === "status") {
    const s = await ref.get();
    return json({ supported: pushConfigured(), enabled: Object.keys(s.exists ? s.data().subs || {} : {}).length > 0 });
  }

  if (body.action === "unsubscribe") {
    await ref.delete();
    return json({ ok: true });
  }

  if (body.action === "subscribe") {
    if (!pushConfigured()) return json({ error: "not-configured" }, 503);
    const sub = body.subscription;
    if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) {
      return json({ error: "bad-subscription" }, 400);
    }
    const s = await ref.get();
    const subs = s.exists ? s.data().subs || {} : {};
    const id = emailId(sub.endpoint);
    if (!subs[id] && Object.keys(subs).length >= 5) return json({ error: "too-many-devices" }, 400);
    await ref.set({ subs: { [id]: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } } } }, { merge: true });
    return json({ ok: true });
  }

  return json({ error: "bad-request" }, 400);
}

