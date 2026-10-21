import crypto from "node:crypto";
import { LEHIGH, getAdmin, json } from "./_server.js";

// One-way hash of an email, so we can recognise an address later without storing it.
export const emailHmac = (email) =>
  crypto
    .createHmac("sha256", process.env.CODE_PEPPER || process.env.FIREBASE_SERVICE_ACCOUNT || "dev-pepper")
    .update(`email:${String(email).trim().toLowerCase()}`)
    .digest("hex");

// Verifies the caller's Firebase ID token. Returns { uid, email, fb } or throws a Response.
export async function requireStudent(req) {
  const header = req.headers.get("authorization") || "";
  const idToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!idToken) throw json({ error: "signed-out" }, 401);
  let fb;
  try { fb = getAdmin(); } catch { throw json({ error: "not-configured" }, 503); }
  try {
    const t = await fb.auth.verifyIdToken(idToken);
    if (!t.email_verified || !LEHIGH.test(t.email || "")) throw new Error("not-lehigh");
    return { uid: t.uid, email: t.email.toLowerCase(), fb };
  } catch {
    throw json({ error: "signed-out" }, 401);
  }
}

export async function currentWeek(db) {
  const s = await db.collection("meta").doc("week").get();
  if (!s.exists) return null;
  const w = s.data();
  return { id: w.id, opensAt: w.opensAt, revealAt: w.revealAt, locksAt: w.locksAt ?? w.revealAt };
}

// Counts an action against a per-key limit. Returns false once the limit is used up.
export async function allow(db, key, { max, windowMs }) {
  const ref = db.collection("limits").doc(key);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.exists ? s.data() : null;
    const fresh = !d || now - d.start > windowMs;
    const count = fresh ? 0 : d.count;
    if (count >= max) return false;
    tx.set(ref, { start: fresh ? now : d.start, count: count + 1 });
    return true;
  });
}

export const ipOf = (req) => (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();

// Turns a saved ("waiting") pick into a real pick for the current week, if picking is open and
// the sender hasn't picked anyone yet. Writes nothing either person can see.
export async function activatePick(db, fromUid, toUid) {
  const week = await currentWeek(db);
  const now = Date.now();
  if (!week || now < week.opensAt || now >= week.locksAt || fromUid === toUid) return false;
  const ref = db.collection("picks").doc(`${week.id}_${fromUid}`);
  if ((await ref.get()).exists) return false;
  await ref.set({ week: week.id, from: fromUid, to: toUid, viaWaiting: true });
  return true;
}

export async function isBlockedEither(db, a, b) {
  const [x, y] = await Promise.all([
    db.collection("blocks").doc(`${a}_${b}`).get(),
    db.collection("blocks").doc(`${b}_${a}`).get(),
  ]);
  return x.exists || y.exists;
}
