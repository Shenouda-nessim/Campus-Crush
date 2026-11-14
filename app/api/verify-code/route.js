import crypto from "node:crypto";
import { isCollegeEmail, MAX_ATTEMPTS, emailId, getAdmin, hashCode, json, bump, sessionCookie } from "../_server.js";

export const runtime = "nodejs";

// Checks the code and, if it's right, returns a Firebase sign-in token for that student.
export async function POST(req) {
  let email, code;
  try { ({ email, code } = await req.json()); } catch { return json({ error: "bad-request" }, 400); }
  email = String(email || "").trim().toLowerCase();
  code = String(code || "").replace(/\D/g, "");
  if (!isCollegeEmail(email) || code.length !== 6) return json({ error: "bad-request" }, 400);

  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }

  const db = fb.db;
  const ref = db.collection("authCodes").doc(emailId(email));

  const verdict = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return "expired";
    const d = snap.data();
    if (Date.now() > d.expiresAt) { tx.delete(ref); return "expired"; }
    if (d.attempts >= MAX_ATTEMPTS) return "locked";
    const a = Buffer.from(hashCode(email, code));
    const b = Buffer.from(d.codeHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      tx.update(ref, { attempts: d.attempts + 1 });
      return "wrong";
    }
    tx.delete(ref); // one use only
    return "ok";
  });
  if (verdict !== "ok") return json({ error: verdict }, verdict === "locked" ? 429 : 400);

  const auth = fb.auth;
  let user;
  try {
    user = await auth.getUserByEmail(email);
    if (!user.emailVerified) user = await auth.updateUser(user.uid, { emailVerified: true });
  } catch {
    user = await auth.createUser({ email, emailVerified: true });
  }
  const token = await auth.createCustomToken(user.uid);
  await bump(fb.db, "codesVerified");
  return new Response(JSON.stringify({ token }), {
    status: 200,
    headers: { "content-type": "application/json", "cache-control": "no-store", "set-cookie": sessionCookie(user.uid) },
  });
}
