import crypto from "node:crypto";
import {
  allow, appUrl, bump, openLabel, sealLabel, emailHmac, hintNewsEmail, mailConfigured, matchEmail, nameHmac, noteEmail, nowMs, pushConfigured, pushToUser, scramble, sendMail,
  unsubHeaders, unsubUrl,
} from "./_server.js";
import { forgetOutside, keepOutside } from "./_nudge.js";
import { BRAND } from "../brand.js";
import { isFullName, nameKey } from "../nameKey.js";
import { isCollegeEmail, sameSchool, schoolOf, scopedKey } from "../schools.js";
import { HINT_QUESTIONS } from "../hintQuestions.js";
import { cleanPhrase, phraseSentence, shownPhrase } from "../phrases.js";
import { MATCH_WINDOW_MS } from "../schedule.js";

const DAY = 24 * 60 * 60 * 1000;

// ---------------- Finding the person ----------------
export async function memberByEmail(db, email) {
  const s = await db.collection("emailIndex").doc(emailHmac(email)).get();
  return s.exists ? s.data().uid : null;
}

// Each school is its own pool. Everything here finds people only inside one school, so nothing ever reaches another school.
export async function schoolOfUid(db, uid) {
  return schoolOf((await db.collection("users").doc(uid).get()).data()?.email);
}

// Only counts if exactly one member OF THAT SCHOOL has that full name.
export async function memberByName(db, school, key) {
  const snap = await db.collection("directory").where("nameKey", "==", scopedKey(school, key)).limit(2).get();
  return snap.size === 1 ? snap.docs[0].id : null;
}

export async function isBlockedEither(db, a, b) {
  const [x, y] = await Promise.all([db.collection("blocks").doc(`${a}_${b}`).get(), db.collection("blocks").doc(`${b}_${a}`).get()]);
  return x.exists || y.exists;
}

// ---------------- Picks ----------------
// A student can keep up to 5 people picked, and add at most 7 new picks per rolling week, so nobody can scan the
// whole campus to see who picked them. While someone is matched their other picks are put on hold (nothing can match
// them, nobody is told), and they can add each one back, with one tap, once the match is over. Adding a pick never says whether the person is a member, and nothing in the app lets anyone find out.
export const MAX_PICKS = 5;
export const PICKS_PER_WEEK = 7;
// A few people (set in UNLIMITED_PICKS_EMAILS, comma separated) can keep as many picks as they like.
const unlimitedList = () => (process.env.UNLIMITED_PICKS_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
async function maxPicksFor(db, uid) {
  const list = unlimitedList();
  if (!list.length) return MAX_PICKS;
  const email = String((await db.collection("users").doc(uid).get()).data()?.email || "").toLowerCase();
  return list.includes(email) ? null : MAX_PICKS;   // null = no limit
}

async function allPicks(db, uid) {
  const snap = await db.collection("picks").where("from", "==", uid).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
const activePicks = async (db, uid) => (await allPicks(db, uid)).filter((p) => p.active);

// A crush saved by the old one-crush design becomes one pick here.
async function migrateLegacy(db, uid) {
  const ref = db.collection("crushes").doc(uid);
  const s = await ref.get();
  if (!s.exists) return;
  const d = s.data();
  if (d.active && d.toNameHash) {
    await db.collection("picks").doc(`${uid}_legacy`).set({
      from: uid, toUid: d.toUid || null, toEmailHash: d.toEmailHash || null, toNameHash: d.toNameHash, active: true, createdAt: d.updatedAt || nowMs(),
    });
  }
  await ref.delete();
}

export async function listPicks(db, uid) {
  await migrateLegacy(db, uid);
  const picks = (await allPicks(db, uid)).sort((x, y) => x.createdAt - y.createdAt)
    .map((p) => ({ id: p.id, createdAt: p.createdAt, paused: !p.active, label: p.label ? openLabel(uid, p.label) : null, hint: p.hint || "", phrase: p.phrase || null }));
  return { picks, max: await maxPicksFor(db, uid) };
}

// Adds, changes or clears the hint on one of your own picks (already checked with cleanHint). If the person is a member,
// they see the new hint next to "Person N" in the app. They aren't pinged about it, so nobody is nagged.
export async function setPickHint(db, uid, id, hint) {
  const ref = db.collection("picks").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().from !== uid) return false;
  await ref.update({ hint });
  return true;
}

// hint: an optional line (already checked with cleanHint) kept with the pick, so a member who was picked can read it in the app.
// phrase: one of the set phrases (the note that will be sent), or null to save the pick without telling anyone.
export async function addPick(db, uid, { name, email, hint = "", phrase = null }) {
  await migrateLegacy(db, uid);
  const now = nowMs();
  const key = nameKey(name);
  const school = await schoolOfUid(db, uid);
  if (email && !sameSchool(email, (await db.collection("users").doc(uid).get()).data()?.email)) return { error: "other-school" };
  // The email is the best way to find someone, but people have more than one school address. If it matches nobody, a
  // name that belongs to exactly one member still finds them.
  const found = (email ? await memberByEmail(db, email) : null) || (await memberByName(db, school, key));
  const toUid = found && found !== uid ? found : null;
  phrase = cleanPhrase(phrase);
  const toEmailHash = email ? emailHmac(email) : null;
  const toNameHash = nameHmac(scopedKey(school, key));   // per school, so a name never reaches another school
  const id = `${uid}_${(toEmailHash || toNameHash).slice(0, 32)}`;

  if (await currentMatch(db, uid, now)) return { error: "matched" };
  const mine = await allPicks(db, uid); // held picks still count toward the limit and the duplicate check
  const dup = mine.find((p) => p.id === id || (toUid && p.toUid === toUid) || p.toNameHash === toNameHash);
  if (dup) {
    const fill = {};
    if (!dup.label) fill.label = sealLabel(uid, name);
    if (hint && !dup.hint) fill.hint = hint;
    if (Object.keys(fill).length) await db.collection("picks").doc(dup.id).update(fill);
    return { id: dup.id, matched: !!(await currentMatch(db, uid, now)), member: false, duplicate: true };
  }
  const cap = await maxPicksFor(db, uid);
  if (cap !== null && mine.length >= cap) return { error: "full" };
  if (cap !== null && !(await allow(db, `pick_week_${uid}`, { max: PICKS_PER_WEEK, windowMs: 7 * DAY }))) return { error: "limit-week" };

  await db.collection("picks").doc(id).set({ from: uid, toUid, toEmailHash, toNameHash, active: true, createdAt: now, label: sealLabel(uid, name), hint, phrase });
  await bump(db, "picks");
  const matched = !!(await tryMatch(db, uid, now));
  if (!matched && toUid && phrase) await notifyPicked(db, uid, toUid, phrase);
  return { id, matched, member: !!toUid };
}

// Tells a member that someone picked them, without saying who. Every person who picks them sends one alert, but the same
// person only ever sends one (removing and re-adding doesn't repeat it), a member gets at most 10 a day, and nothing is
// sent when either side has blocked the other. The alert waits inside the app (and is pushed if they turned
// notifications on). It never changes what the picker sees.
async function notifyPicked(db, from, toUid, phrase) {
  try {
    if (await isBlockedEither(db, from, toUid)) return;
    if (!(await allow(db, `picked_pair_${from}_${toUid}`, { max: 1, windowMs: 365 * DAY }))) return;
    if (!(await allow(db, `picked_alert_${toUid}`, { max: 10, windowMs: DAY }))) return;
    await db.collection("alerts").add({ to: toUid, at: nowMs() });
    const hideLooks = !!(await db.collection("users").doc(toUid).get()).data()?.hideLooks;
    if (pushConfigured()) await pushToUser(db, toUid, { title: BRAND, body: `${phraseSentence(shownPhrase(phrase, hideLooks))} Open ${BRAND} to see more.`, url: "/pick" });
  } catch {}
}

// The in-app alerts waiting for a member. Only a count and times, never anything about who.
export async function listAlerts(db, uid) {
  const snap = await db.collection("alerts").where("to", "==", uid).get();
  return { count: snap.size };
}

export const clearAlerts = (db, uid) => purge(db.collection("alerts").where("to", "==", uid));

// ---------------- Hints ----------------
// Everyone who has picked a member shows up to that member as "Person 1", "Person 2"... (numbered in the order they
// picked, and the numbers never shift). Each person can be asked, separately, for a hint, and answers with yes/no
// questions and/or a short line. Neither side ever sees the other's name. One request per pair, ever, so nobody can be
// pestered, and a request only exists because the asker chose to send it. The picker only finds out someone is a member
// when that happens.
// A hintRequests doc exists for every pair. status: "idle" (nothing asked yet), "open" (waiting for the picker),
// "declined" (the picker said not now; the asker just keeps seeing "waiting") or "sent" (there is an answer).
// The id is scrambled, because it is sent to the app: it must not contain either person's account id.
const hintDoc = (db, crush, picker) => db.collection("hintRequests").doc(scramble("hint", `${crush}|${picker}`));

// Push plus a short email that says nothing about who or what, for people who never turned on notifications.
async function hintNews(db, uid, kind, push) {
  try { if (pushConfigured()) await pushToUser(db, uid, push); } catch {}
  try {
    if (!mailConfigured()) return;
    const email = (await db.collection("users").doc(uid).get()).data()?.email;
    if (!email || (await db.collection("suppress").doc(emailHmac(email)).get()).exists) return;
    if (!(await allow(db, `hintmail_${uid}`, { max: 3, windowMs: DAY }))) return;
    const unsub = unsubUrl(email);
    await sendMail({ to: email, ...hintNewsEmail(unsub, kind), headers: unsubHeaders(unsub) });
  } catch {}
}

// Asks one person (by the id of their row) for a hint. question: an optional line for them to answer (already checked
// with cleanQuestion).
export async function requestHint(db, uid, id, question = "") {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().crush !== uid || s.data().status !== "idle") return { error: "not-found" };
  const picker = s.data().picker;
  if (await isBlockedEither(db, uid, picker)) return { error: "not-found" };
  if (!(await allow(db, `hintreq_${uid}`, { max: 10, windowMs: DAY }))) return { error: "too-many" };
  await ref.update({ status: "open", question, last: nowMs() });
  await hintNews(db, picker, "ask", { title: "Someone wants a hint", body: `Someone you picked on ${BRAND} is curious. Send a hint, they'll never see your name.`, url: "/pick" });
  return { ok: true };
}

// What this member has waiting: one row per person who picked them (with the hint they left, and the state of any
// request), and the requests from people they picked that they can answer.
export async function hintInbox(db, uid) {
  const [asked, got, pickedMe] = await Promise.all([
    db.collection("hintRequests").where("picker", "==", uid).get(),
    db.collection("hintRequests").where("crush", "==", uid).get(),
    db.collection("picks").where("toUid", "==", uid).where("active", "==", true).get(),
  ]);
  const asks = asked.docs.filter((d) => d.data().status === "open").sort((x, y) => x.data().last - y.data().last || (x.id < y.id ? -1 : 1))
    .map((d) => ({ id: d.id, question: d.data().question || "" }));

  const now = nowMs();
  const live = new Map();   // picker -> their pick
  // A pick saved with "Don't notify them" (phrase null) never shows up here. Older picks have no phrase field and show as "interesting".
  for (const d of pickedMe.docs) { const p = d.data(); if (p.from && p.from !== uid && p.phrase !== null) live.set(p.from, p); }
  const hideLooks = !!(await db.collection("users").doc(uid).get()).data()?.hideLooks;
  const have = new Map(got.docs.map((d) => [d.id, d]));
  // A row is made the first time you open the app after someone picks you, dated when they picked, so it also covers
  // picks made before you joined and keeps every number where it was.
  for (const [picker, p] of live) {
    const ref = hintDoc(db, uid, picker);
    if (have.has(ref.id) || (await isBlockedEither(db, uid, picker))) continue;
    const data = { crush: uid, picker, at: p.createdAt || now, status: "idle", last: now };
    await ref.set(data);
    have.set(ref.id, { id: ref.id, data: () => data });
  }
  const rows = [];
  [...have.values()].sort((x, y) => x.data().at - y.data().at || (x.id < y.id ? -1 : 1)).forEach((d, i) => {
    const x = d.data();
    const pick = live.get(x.picker);
    if (x.hidden || (!pick && x.status !== "sent")) return;   // gone (they removed their pick) unless there is an answer to read
    rows.push({
      id: d.id, n: i + 1, firstHint: pick?.hint || "", phrase: shownPhrase(pick?.phrase, hideLooks),
      state: x.status === "sent" ? "sent" : x.status === "idle" ? "idle" : "waiting",
      question: x.question || "", answers: x.answers || [], text: x.text || "", answer: x.answer || null,
    });
  });
  return { asks, rows };
}

export async function sendHint(db, uid, id, { answers, text, answer }) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().picker !== uid || s.data().status !== "open") return { error: "not-found" };
  const crush = s.data().crush;
  if (await isBlockedEither(db, uid, crush)) return { error: "not-found" };
  const clean = HINT_QUESTIONS.filter((q) => typeof answers?.[q.id] === "boolean").map((q) => ({ q: q.id, a: answers[q.id] }));
  const hint = cleanHint(text);
  if (hint === null) return { error: "bad-hint" };
  const reply = s.data().question && (answer === "yes" || answer === "no") ? answer : null;
  if (!clean.length && !hint && !reply) return { error: "empty" };
  await ref.update({ status: "sent", answers: clean, text: hint, answer: reply, answeredAt: nowMs(), last: nowMs() });
  await hintNews(db, crush, "hint", { title: "You got a hint", body: `Open ${BRAND} to see a hint about who picked you.`, url: "/pick" });
  return { ok: true };
}

// The picker says "not now". The asker is never told.
export async function declineHint(db, uid, id) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (s.exists && s.data().picker === uid && s.data().status === "open") await ref.update({ status: "declined" });
}

// The asker dismisses a hint they've read.
export async function hideHint(db, uid, id) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  // Only a marker is kept, so the person doesn't come back later; whatever they said is cleared.
  if (s.exists && s.data().crush === uid) await ref.update({ hidden: true, answers: [], text: "", question: "", answer: null });
}

// A question is about a class, place or time, not a person. A capital letter in the middle of a sentence usually means a
// name ("are you Sarah?"), so those are turned away, except days, months, and "I". Lowercase names can still slip
// through, which is fine: the other person sees the question first and can simply not answer.
const NOT_NAMES = new Set(["I", "I'm", "I'd", "I'll", "I've", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
export function cleanQuestion(raw) {
  const q = cleanHint(raw);
  if (!q) return q;
  const words = q.split(" ");
  const nameLike = words.some((w, i) => {
    const bare = w.replace(/[?.,!;:]+$/, "");
    return i > 0 && /^[A-Z][a-z']+$/.test(bare) && !NOT_NAMES.has(bare);
  });
  return nameLike ? null : q;
}

// After a block or report the row is emptied and hidden, not deleted, so the other people's numbers don't shift.
const retire = (ref) => ref.update({ hidden: true, status: "blocked", answers: [], text: "", question: "", answer: null });

// The asker reports a hint. It is passed to the organizers with what was said, and the sender is blocked and the hint removed.
export async function reportHint(db, uid, id) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().crush !== uid) return;
  const d = s.data();
  const pick = await db.collection("picks").where("from", "==", d.picker).where("toUid", "==", uid).limit(1).get();
  const firstHint = pick.empty ? "" : pick.docs[0].data().hint || "";
  await db.collection("reports").add({ reporter: uid, target: d.picker, reason: "Reported hint", hint: { firstHint, question: d.question || "", answer: d.answer || null, text: d.text || "", answers: d.answers || [] }, createdAt: nowMs() });
  await blockUser(db, uid, d.picker, "Someone who sent a hint");
  await retire(ref);
}

// The picker blocks whoever asked, without ever learning who it was.
export async function blockAsker(db, uid, id) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().picker !== uid) return;
  await blockUser(db, uid, s.data().crush, "Someone who asked for a hint");
  await retire(ref);
}

// The asker blocks whoever sent a hint, without ever learning who it was.
export async function blockHinter(db, uid, id) {
  const ref = db.collection("hintRequests").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().crush !== uid) return;
  await blockUser(db, uid, s.data().picker, "Someone who sent a hint");
  await retire(ref);
}

// Adds a held pick back after a match has ended. It can match right away if they still have you picked.
export async function resumePick(db, uid, id) {
  const now = nowMs();
  if (await currentMatch(db, uid, now)) return { error: "matched" };
  const ref = db.collection("picks").doc(String(id));
  const s = await ref.get();
  if (!s.exists || s.data().from !== uid) return { error: "not-found" };
  if (!s.data().active) await ref.update({ active: true });
  return { matched: !!(await tryMatch(db, uid, now)) };
}

// Saves (or fills in) the name shown for one of your own picks.
export async function labelPick(db, uid, id, name) {
  const ref = db.collection("picks").doc(String(id));
  const s = await ref.get();
  if (s.exists && s.data().from === uid) await ref.update({ label: sealLabel(uid, String(name).trim().slice(0, 80)) });
}

export async function removePick(db, uid, id) {
  const ref = db.collection("picks").doc(String(id));
  const s = await ref.get();
  if (s.exists && s.data().from === uid) await ref.delete();
}

// When a new student joins, any saved picks that were waiting for them find them.
export async function linkPending(db, uid, email, name) {
  const key = nameKey(name);
  const school = schoolOf(email);
  await forgetOutside(db, email);   // they joined, so the locked address kept for a follow-up is deleted
  const byEmail = await db.collection("picks").where("toEmailHash", "==", emailHmac(email)).where("toUid", "==", null).get();
  for (const d of byEmail.docs) if (d.data().from !== uid) await d.ref.update({ toUid: uid });
  if (await memberByName(db, school, key) === uid) {
    const byName = await db.collection("picks").where("toNameHash", "==", nameHmac(scopedKey(school, key))).where("toUid", "==", null).get();
    for (const d of byName.docs) if (d.data().from !== uid) await d.ref.update({ toUid: uid });
  }
}

// ---------------- Matching ----------------
// The moment two people have each picked the other, they match (the first mutual pick wins; someone can only
// have one open match at a time). Both are told right away, with a message that names nobody.
async function currentMatch(db, uid, now) {
  const snap = await db.collection("matches").where("members", "array-contains", uid).get();
  return snap.docs.find((d) => d.data().expiresAt > now) || null;
}

export async function tryMatch(db, uid, now = nowMs()) {
  if (await currentMatch(db, uid, now)) return null;
  const mine = (await activePicks(db, uid)).filter((p) => p.toUid).sort((x, y) => x.createdAt - y.createdAt);
  for (const p of mine) {
    const back = await db.collection("picks").where("from", "==", p.toUid).where("toUid", "==", uid).where("active", "==", true).limit(1).get();
    if (back.empty) continue;
    if (await isBlockedEither(db, uid, p.toUid)) continue;
    if (await currentMatch(db, p.toUid, now)) continue;
    return createMatch(db, uid, p.toUid, now);
  }
  return null;
}

async function createMatch(db, x, y, now) {
  const [a, b] = [x, y].sort();
  const ref = db.collection("matches").doc(`${a}_${b}`);
  const created = await db.runTransaction(async (tx) => {
    const [exists, ua, ub] = await Promise.all([tx.get(ref), tx.get(db.collection("users").doc(a)), tx.get(db.collection("users").doc(b))]);
    if (exists.exists) return false;
    if (!sameSchool(ua.data()?.email, ub.data()?.email)) return false;   // a safety net: nothing ever matches across schools
    tx.set(ref, { members: [a, b], names: { [a]: ua.data()?.name || "", [b]: ub.data()?.name || "" }, createdAt: now, expiresAt: now + MATCH_WINDOW_MS, contacts: {} });
    return true;
  });
  if (created) {
    await bump(db, "matches");
    await Promise.all([holdOtherPicks(db, a, b), holdOtherPicks(db, b, a)]);
    await Promise.all([notifyMatch(db, a), notifyMatch(db, b)]);
  }
  return ref.id;
}

// Puts a matched person's other picks on hold. Nobody is told, and they can be added back once the match ends.
async function holdOtherPicks(db, uid, partner) {
  for (const p of await activePicks(db, uid)) if (p.toUid !== partner) await db.collection("picks").doc(p.id).update({ active: false });
}

async function notifyMatch(db, uid) {
  try {
    if (pushConfigured()) await pushToUser(db, uid, { title: "You have a match", body: `Open ${BRAND} to see who.`, url: "/match" });
    if (!mailConfigured()) return;
    const email = (await db.collection("users").doc(uid).get()).data()?.email;
    if (!email || (await db.collection("suppress").doc(emailHmac(email)).get()).exists) return;
    const unsub = unsubUrl(email);
    await sendMail({ to: email, ...matchEmail(unsub), headers: unsubHeaders(unsub) });
  } catch {}
}

async function dropPicksBetween(db, x, y) {
  for (const [from, to] of [[x, y], [y, x]]) {
    const snap = await db.collection("picks").where("from", "==", from).where("toUid", "==", to).get();
    for (const d of snap.docs) await d.ref.delete();
  }
}

export async function expireMatch(db, doc) {
  const [x, y] = doc.data().members;
  await dropPicksBetween(db, x, y); // both go back to choosing
  await doc.ref.delete();
}

// The caller's open match, if any. Expired matches are removed (and the picks behind them) on the way.
export async function activeMatch(db, uid, now = nowMs()) {
  const snap = await db.collection("matches").where("members", "array-contains", uid).get();
  let found = null;
  for (const doc of snap.docs) {
    const m = doc.data();
    if (m.expiresAt <= now) { await expireMatch(db, doc); continue; }
    const other = m.members.find((x) => x !== uid);
    if (await isBlockedEither(db, uid, other)) { await doc.ref.delete(); continue; }
    if (!found || m.createdAt > found.data.createdAt) found = { id: doc.id, ref: doc.ref, data: m, other };
  }
  if (!found && (await tryMatch(db, uid, now))) return activeMatch(db, uid, now);
  return found;
}

// Contact sharing. Each person chooses what to share with their match: phone, Instagram and/or Snapchat. Nothing is shown
// until BOTH have shared. The details live only on the match and are deleted with it when the 48 hours end.
export function cleanContact(c) {
  if (!c || typeof c !== "object") return null;
  const out = {};
  const phone = String(c.phone || "").replace(/[^\d+]/g, "");
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return null;
    out.phone = phone;
  }
  const ig = String(c.instagram || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  if (ig) {
    if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) return null;
    out.instagram = ig;
  }
  const sc = String(c.snapchat || "").trim().replace(/^https?:\/\/(www\.)?snapchat\.com\/add\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  if (sc) {
    if (!/^[A-Za-z][A-Za-z0-9._-]{2,14}$/.test(sc)) return null;
    out.snapchat = sc;
  }
  return Object.keys(out).length ? out : null;
}

export async function swapState(db, match, uid, { contact = null } = {}) {
  if (contact) await match.ref.update({ ["contacts." + uid]: contact });
  const fresh = (await match.ref.get()).data();
  const mine = fresh.contacts?.[uid] || null;
  const theirs = fresh.contacts?.[match.other] || null;
  if (mine && theirs) return { status: "both", mine, theirs };
  return mine ? { status: "waiting", mine } : { status: "none" };
}

// Ends a match for both people without blocking anyone. They can pick each other again later.
export async function unmatch(db, match) {
  const [x, y] = match.data.members;
  await dropPicksBetween(db, x, y);
  await match.ref.delete();
}

// Blocking also ends the match, and they can never match again until the blocker unblocks. The name is kept
// only so the blocker can see who they blocked.
export async function blockUser(db, uid, target, name = "") {
  await db.collection("blocks").doc(`${uid}_${target}`).set({ blocker: uid, blocked: target, name, createdAt: nowMs() });
  const snap = await db.collection("matches").where("members", "array-contains", uid).get();
  for (const d of snap.docs) if (d.data().members.includes(target)) await d.ref.delete();
  const mine = await db.collection("picks").where("from", "==", uid).where("toUid", "==", target).get();
  for (const d of mine.docs) await d.ref.delete();
}

export async function listBlocks(db, uid) {
  const snap = await db.collection("blocks").where("blocker", "==", uid).get();
  return snap.docs.map((d) => ({ id: d.id, name: d.data().name || "Someone", createdAt: d.data().createdAt }));
}

export async function unblock(db, uid, id) {
  const ref = db.collection("blocks").doc(String(id));
  const s = await ref.get();
  if (s.exists && s.data().blocker === uid) await ref.delete();
}

// ---------------- The anonymous note ----------------
// Emails the person ONE short note, ever (only used for people who are not members). It never says who it is from. Returns a status the sender can see,
// which never depends on whether the recipient is a member or was already emailed.
// A hint is short plain text. No links or contact details, so a note can't be used to pull someone off the app or spam them.
export function cleanHint(raw) {
  const hint = String(raw || "").replace(/\s+/g, " ").trim();
  if (!hint) return "";
  if (hint.length > 140) return null;
  if (/https?:|www\.|\.(com|net|org|edu|io|co|me|ly)\b|@|\d[\s.\-()]*\d[\s.\-()]*\d[\s.\-()]*\d[\s.\-()]*\d[\s.\-()]*\d[\s.\-()]*\d/i.test(hint)) return null;
  return hint;
}

export const NOTES_PER_WEEK_PER_PERSON = 3;

export async function sendAnonymousNote(db, uid, email, phrase = "interesting") {
  email = String(email || "").trim().toLowerCase();
  if (!isCollegeEmail(email)) return "not-college";
  if (!sameSchool(email, (await db.collection("users").doc(uid).get()).data()?.email)) return "other-school";   // notes only go to people at your own school
  if (!mailConfigured()) return "not-configured";
  const h = emailHmac(email);
  if ((await db.collection("suppress").doc(h).get()).exists) return "ok";   // they unsubscribed
  // Different people can each send them a note, but the same person only ever sends one to the same address, and one
  // person can't be flooded: at most NOTES_PER_WEEK_PER_PERSON notes a week from everyone combined. The sender is never
  // told about any of this, so the reply never depends on whether the person is a member or how many others wrote.
  const pair = emailHmac(`note|${uid}|${email}`);
  const ref = db.collection("contacted").doc(pair);
  if ((await ref.get()).exists) return "ok";
  // (filtered here, not in the query: a query with both a match and a range needs a database index)
  const since = nowMs() - 7 * DAY;
  const recent = (await db.collection("contacted").where("r", "==", h).get()).docs.filter((d) => d.data().at > since);
  if (recent.length >= NOTES_PER_WEEK_PER_PERSON) return "ok";
  if (!(await allow(db, `note_week_${uid}`, { max: 1, windowMs: 7 * DAY }))) return "limit-week";
  if (!(await allow(db, `note_total_${uid}`, { max: 3, windowMs: 90 * DAY }))) return "limit-total";
  const first = await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return false;
    tx.set(ref, { r: h, at: nowMs() });
    return true;
  });
  if (!first) return "ok";
  try {
    const unsub = unsubUrl(email);
    await sendMail({ to: email, ...noteEmail(unsub, cleanPhrase(phrase) || "interesting"), headers: unsubHeaders(unsub) });
    await bump(db, "notes");
    try { await keepOutside(db, email); } catch {}   // kept locked for 30 days so one follow-up is possible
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



// ---------------- Your settings ----------------
export async function getPrefs(db, uid) {
  return { hideLooks: !!(await db.collection("users").doc(uid).get()).data()?.hideLooks };
}
export async function setPrefs(db, uid, { hideLooks }) {
  await db.collection("users").doc(uid).update({ hideLooks: !!hideLooks });
}
