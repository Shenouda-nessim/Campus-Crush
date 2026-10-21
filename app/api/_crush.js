import crypto from "node:crypto";
import {
  LEHIGH, allow, appUrl, emailHmac, mailConfigured, nameHmac, noteEmail, nowMs, sendMail, unsubHeaders, unsubUrl,
} from "./_server.js";
import { isFullName, nameKey } from "../nameKey.js";
import { MATCH_WINDOW_MS, lastReveal } from "../schedule.js";

const DAY = 24 * 60 * 60 * 1000;

// ---------------- Finding the person ----------------
export async function memberByEmail(db, email) {
  const s = await db.collection("emailIndex").doc(emailHmac(email)).get();
  return s.exists ? s.data().uid : null;
}

// Only counts if exactly one member has that full name.
export async function memberByName(db, key) {
  const snap = await db.collection("directory").where("nameKey", "==", key).limit(2).get();
  return snap.size === 1 ? snap.docs[0].id : null;
}

export async function isBlockedEither(db, a, b) {
  const [x, y] = await Promise.all([db.collection("blocks").doc(`${a}_${b}`).get(), db.collection("blocks").doc(`${b}_${a}`).get()]);
  return x.exists || y.exists;
}

// ---------------- The crush ----------------
// Saves (or replaces) someone's crush. Nothing here tells the caller whether the person is a member.
export async function saveCrush(db, uid, { name, email, recurring = true }) {
  const now = nowMs();
  await settle(db, uid, now); // lock in any reveal that already happened before changing anything
  const key = nameKey(name);
  const toUid = email ? await memberByEmail(db, email) : await memberByName(db, key);
  await db.collection("crushes").doc(uid).set({
    active: true,
    recurring: recurring !== false, // keep this crush every week until turned off (default), or just this Friday
    endedAt: null,
    toUid: toUid && toUid !== uid ? toUid : null,
    toEmailHash: email ? emailHmac(email) : null,
    toNameHash: nameHmac(key),
    updatedAt: now,
  });
}

export async function turnOffCrush(db, uid) {
  await settle(db, uid, nowMs());
  const ref = db.collection("crushes").doc(uid);
  if ((await ref.get()).exists) await ref.update({ active: false, updatedAt: nowMs() });
}

// When a new student joins, any saved crushes that were waiting for them find them.
export async function linkPending(db, uid, email, name) {
  const key = nameKey(name);
  const byEmail = await db.collection("crushes").where("toEmailHash", "==", emailHmac(email)).where("toUid", "==", null).get();
  for (const d of byEmail.docs) if (d.id !== uid) await d.ref.update({ toUid: uid });
  if (await memberByName(db, key) === uid) {
    const byName = await db.collection("crushes").where("toNameHash", "==", nameHmac(key)).where("toEmailHash", "==", null).where("toUid", "==", null).get();
    for (const d of byName.docs) if (d.id !== uid) await d.ref.update({ toUid: uid });
  }
}

// ---------------- Reveal ----------------
// If two people have each had the other as their crush since before the last reveal, they matched at that
// reveal. This creates the match (once) the first time either of them asks, as long as its window is open.
export async function settle(db, uid, now = nowMs()) {
  const T = lastReveal(now);
  const meRef = db.collection("crushes").doc(uid);
  const me = await meRef.get();
  if (!me.exists) return null;
  const d = me.data();
  const id = await createMatchIfMutual(db, uid, d, T, now);
  // A "this Friday only" crush ends once its reveal has been processed (the match above is already saved).
  if (d.active && d.recurring === false && d.updatedAt <= T) await meRef.update({ active: false, endedAt: T });
  return id;
}

async function createMatchIfMutual(db, uid, d, T, now) {
  if (!d.active || !d.toUid || d.updatedAt > T) return null;
  const other = await db.collection("crushes").doc(d.toUid).get();
  const o = other.exists ? other.data() : null;
  if (!o || !o.active || o.toUid !== uid || o.updatedAt > T) return null;
  if (await isBlockedEither(db, uid, d.toUid)) return null;
  const expiresAt = T + MATCH_WINDOW_MS;
  if (now >= expiresAt) return null; // the window already closed
  const [a, b] = [uid, d.toUid].sort();
  const ref = db.collection("matches").doc(`${T}_${a}_${b}`);
  await db.runTransaction(async (tx) => {
    const [exists, ua, ub] = await Promise.all([tx.get(ref), tx.get(db.collection("users").doc(a)), tx.get(db.collection("users").doc(b))]);
    if (exists.exists) return;
    tx.set(ref, { members: [a, b], names: { [a]: ua.data()?.name || "", [b]: ub.data()?.name || "" }, createdAt: T, expiresAt, agree: {} });
  });
  return ref.id;
}

// Does this person have a reveal waiting for them? (Includes a "this Friday only" crush that just ended.)
export function eligibleThisReveal(crush, now = nowMs()) {
  const T = lastReveal(now);
  return !!(crush && crush.updatedAt <= T && (crush.active || crush.endedAt === T));
}

// Switch "keep this crush every week" on or off without restarting the crush's clock.
export async function setRecurring(db, uid, recurring) {
  const ref = db.collection("crushes").doc(uid);
  if ((await ref.get()).exists) await ref.update({ recurring: !!recurring });
}

export async function expireMatch(db, doc) {
  const m = doc.data();
  const [x, y] = m.members;
  for (const [mine, theirs] of [[x, y], [y, x]]) {
    const ref = db.collection("crushes").doc(mine);
    const s = await ref.get();
    if (s.exists && s.data().toUid === theirs) await ref.update({ active: false });
  }
  await doc.ref.delete();
}

// The caller's open match, if any. Expired matches are removed (and both crushes turned off) on the way.
export async function activeMatch(db, uid, now = nowMs()) {
  await settle(db, uid, now);
  const snap = await db.collection("matches").where("members", "array-contains", uid).get();
  let found = null;
  for (const doc of snap.docs) {
    const m = doc.data();
    if (m.expiresAt <= now) { await expireMatch(db, doc); continue; }
    const other = m.members.find((x) => x !== uid);
    if (await isBlockedEither(db, uid, other)) { await doc.ref.delete(); continue; }
    if (!found || m.createdAt > found.data.createdAt) found = { id: doc.id, ref: doc.ref, data: m, other };
  }
  return found;
}

// Number swap. Both people must agree. Phones are only read at that moment, and only before the match expires.
export async function swapState(db, match, uid, { agree = false } = {}) {
  if (agree) {
    await db.runTransaction(async (tx) => {
      const s = await tx.get(match.ref);
      if (!s.exists) return;
      tx.update(match.ref, { [`agree.${uid}`]: true });
    });
  }
  const fresh = (await match.ref.get()).data();
  const mine = !!fresh.agree?.[uid];
  const theirs = !!fresh.agree?.[match.other];
  if (mine && theirs) {
    const [u, o] = await Promise.all([db.collection("users").doc(uid).get(), db.collection("users").doc(match.other).get()]);
    return { status: "both", myPhone: u.data()?.phone || "", theirPhone: o.data()?.phone || "" };
  }
  return { status: mine ? "waiting" : "none" };
}

export async function blockUser(db, uid, target) {
  await db.collection("blocks").doc(`${uid}_${target}`).set({ blocker: uid, blocked: target, createdAt: nowMs() });
  const snap = await db.collection("matches").where("members", "array-contains", uid).get();
  for (const d of snap.docs) if (d.data().members.includes(target)) await d.ref.delete();
  const mine = db.collection("crushes").doc(uid);
  const s = await mine.get();
  if (s.exists && s.data().toUid === target) await mine.update({ active: false });
}

// ---------------- The anonymous note ----------------
// Emails the crush ONE short note, ever. It never says who it is from. Returns a status the sender can see,
// which never depends on whether the recipient is a member or was already emailed.
export async function sendAnonymousNote(db, uid, email) {
  email = String(email || "").trim().toLowerCase();
  if (!LEHIGH.test(email)) return "not-lehigh";
  if (!mailConfigured()) return "not-configured";
  const h = emailHmac(email);
  if ((await db.collection("suppress").doc(h).get()).exists) return "ok";   // they unsubscribed
  if ((await db.collection("contacted").doc(h).get()).exists) return "ok"; // already got one
  if (!(await allow(db, `note_week_${uid}`, { max: 1, windowMs: 7 * DAY }))) return "limit-week";
  if (!(await allow(db, `note_total_${uid}`, { max: 3, windowMs: 90 * DAY }))) return "limit-total";
  const ref = db.collection("contacted").doc(h);
  const first = await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return false;
    tx.set(ref, { at: nowMs() });
    return true;
  });
  if (!first) return "ok";
  try {
    const unsub = unsubUrl(email);
    await sendMail({ to: email, ...noteEmail(unsub), headers: unsubHeaders(unsub) });
  } catch {
    await ref.delete();
    return "send-failed";
  }
  return "ok";
}

export { appUrl, crypto, isFullName };

// ---------------- Invites ----------------
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no look-alike characters
export const newCode = () => Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
export const isFounder = (email) =>
  (process.env.FOUNDER_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean).includes(email);

// Each member has ONE personal invite code that can be shared with many friends (capped, so a leaked link
// can't grow forever). Older single-use codes keep working.
export const INVITE_MAX = 50;
export const FOUNDER_INVITE_MAX = 500;
export async function personalInvite(db, uid, email) {
  const snap = await db.collection("invites").where("by", "==", uid).where("multi", "==", true).limit(1).get();
  if (!snap.empty) {
    const d = snap.docs[0];
    return { code: d.id, uses: d.data().uses || 0, max: d.data().max };
  }
  const code = newCode();
  const max = isFounder(email) ? FOUNDER_INVITE_MAX : INVITE_MAX;
  await db.collection("invites").doc(code).set({ by: uid, multi: true, uses: 0, max, createdAt: nowMs() });
  return { code, uses: 0, max };
}

// Deletes up to a few thousand matching documents.
export async function purge(query, limit = 400) {
  let total = 0;
  for (let i = 0; i < 10; i++) {
    const snap = await query.limit(limit).get();
    if (snap.empty) break;
    const batch = snap.docs[0].ref.firestore.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < limit) break;
  }
  return total;
}


