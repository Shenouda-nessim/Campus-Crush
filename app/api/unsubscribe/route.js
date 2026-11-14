import crypto from "node:crypto";
import { isCollegeEmail, emailHmac, fromB64, getAdmin, json, nowMs, unsubSig } from "../_server.js";
import { forgetOutside } from "../_nudge.js";

export const runtime = "nodejs";

// One-click unsubscribe from the notes and reveal emails. The link carries a signature, so only a
// link we generated for that address works.
export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }
  let email;
  try { email = fromB64(String(body?.e || "")).trim().toLowerCase(); } catch { return json({ error: "bad-link" }, 400); }
  const sig = String(body?.s || "");
  const good = unsubSig(email);
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (!isCollegeEmail(email) || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json({ error: "bad-link" }, 400);
  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  await fb.db.collection("suppress").doc(emailHmac(email)).set({ at: nowMs() });
  await forgetOutside(fb.db, email);   // and the locked copy kept for a follow-up is deleted
  return json({ ok: true });
}
