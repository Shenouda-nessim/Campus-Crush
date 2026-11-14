import crypto from "node:crypto";
import { CODE_TTL_MS, isCollegeEmail, allow, bump, codeEmail, emailId, getAdmin, hashCode, ipOf, json, mailConfigured, sendMail } from "../_server.js";

export const runtime = "nodejs";

// Sends a 6-digit sign-in code to a college (.edu) address (rate limited per address).
export async function POST(req) {
  let email;
  try { ({ email } = await req.json()); } catch { return json({ error: "bad-request" }, 400); }
  email = String(email || "").trim().toLowerCase();
  if (!isCollegeEmail(email)) return json({ error: "not-college" }, 400);

  let fb;
  try {
    fb = getAdmin();
    if (!mailConfigured()) throw new Error("not-configured");
  } catch {
    return json({ error: "not-configured" }, 503);
  }

  const db = fb.db;
  if (!(await allow(db, `ip_${emailId(ipOf(req))}`, { max: 20, windowMs: 60 * 60 * 1000 }))) return json({ error: "too-many" }, 429);
  const ref = db.collection("authCodes").doc(emailId(email));
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const now = Date.now();

  const verdict = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    if (d && now - d.sentAt < 30_000) return "too-soon";
    const inWindow = d && now - d.windowStart < 60 * 60 * 1000;
    const count = inWindow ? d.count : 0;
    if (count >= 5) return "too-many";
    tx.set(ref, {
      codeHash: hashCode(email, code),
      expiresAt: now + CODE_TTL_MS,
      attempts: 0,
      sentAt: now,
      count: count + 1,
      windowStart: inWindow ? d.windowStart : now,
    });
    return "ok";
  });
  if (verdict !== "ok") return json({ error: verdict }, 429);

  try {
    await sendMail({ to: email, ...codeEmail(code) });
  } catch {
    return json({ error: "send-failed" }, 502);
  }
  await bump(db, "codesRequested");
  return json({ ok: true });
}
