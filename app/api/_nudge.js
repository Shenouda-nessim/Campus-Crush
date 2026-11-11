import crypto from "node:crypto";
import { allow, emailHmac, mailConfigured, nowMs, nudgeEmail, openLabel, scramble, sealLabel, sendMail, unsubHeaders, unsubUrl } from "./_server.js";

const DAY = 24 * 60 * 60 * 1000;

// ---------------- Outside emails, kept locked for a short time ----------------
// When someone sends an anonymous note to an address, that address is kept encrypted (not just scrambled) for 30 days, so the
// organizers can send that person ONE follow-up nudge if they still haven't joined. No account id is stored with it, so it
// can never be tied back to whoever sent the note. It is deleted when the person joins, unsubscribes, or after 30 days.
export const OUTSIDE_KEEP_MS = 30 * DAY;
export const OUTSIDE_WAIT_MS = 3 * DAY;   // the follow-up waits at least this long after the note

export async function keepOutside(db, email) {
  const ref = db.collection("outsideEmails").doc(emailHmac(email));
  if ((await ref.get()).exists) return;     // already kept; the first note starts the clock
  if ((await db.collection("emailIndex").doc(emailHmac(email)).get()).exists) return;   // already a member: nothing to keep
  await ref.set({ sealed: sealLabel("outside", email), at: nowMs(), nudged: false });
}
export const forgetOutside = (db, email) => db.collection("outsideEmails").doc(emailHmac(email)).delete();

// ---------------- Who can be nudged ----------------
export const CAMPAIGNS = {
  nopicks: { label: "Members with nobody picked: “Got someone on your mind yet?”" },
  hint: { label: "Members whose picks have no hint yet: “Want to give them a hint?”" },
  picked: { label: "Members someone has picked: “Someone thought you were interesting”" },
  outside: { label: "People emailed a note who haven't joined: one follow-up" },
};

const DAILY_CAP = () => Math.max(0, Number(process.env.NUDGE_DAILY_CAP ?? 25));   // a gentle ramp-up for a young sending domain
export const BATCH_MAX = 10;

// Sends only between 10:00 and 20:59 US Eastern, when people are awake and reading mail.
export function inSendWindow(ms = nowMs()) {
  if (process.env.NUDGE_ANYTIME) return true;
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date(ms)));
  return h >= 10 && h < 21;
}

const sentKey = (campaign, who) => scramble("nudge", `${campaign}|${who}`);

// Everyone currently eligible for a campaign: [{ key, uid?, email, first }]. Never includes someone who unsubscribed, was
// already sent this campaign, or got any nudge in the last 7 days.
export async function audience(db, campaign) {
  const now = nowMs();
  const [recentSnap, suppressSnap] = await Promise.all([
    db.collection("nudges").where("at", ">", now - 7 * DAY).get(),
    db.collection("suppress").get(),
  ]);
  const recent = new Set(recentSnap.docs.map((d) => d.data().u));
  const suppressed = new Set(suppressSnap.docs.map((d) => d.id));
  const sentBefore = async (k) => (await db.collection("nudges").doc(k).get()).exists;
  const out = [];

  if (campaign === "outside") {
    const snap = await db.collection("outsideEmails").get();
    for (const d of snap.docs) {
      const x = d.data();
      if (x.nudged || now - x.at < OUTSIDE_WAIT_MS || now - x.at > OUTSIDE_KEEP_MS) continue;
      const email = openLabel("outside", x.sealed);
      if (!email || suppressed.has(d.id)) continue;
      if ((await db.collection("emailIndex").doc(d.id).get()).exists) { await d.ref.delete(); continue; }   // joined since
      const u = scramble("nudgeu", email);
      if (recent.has(u)) continue;
      out.push({ key: sentKey("outside", d.id), docId: d.id, u, email, first: "" });
    }
    return out;
  }

  const [users, picks, matches] = await Promise.all([
    db.collection("users").get(), db.collection("picks").get(), db.collection("matches").get(),
  ]);
  const pickedAny = new Set(), picked = new Set(), noHint = new Set();
  for (const d of picks.docs) {
    const p = d.data();
    pickedAny.add(p.from);
    if (p.active && !p.hint && now - (p.createdAt || 0) > DAY) noHint.add(p.from);   // a day old, so they've had time to add one
    if (p.active && p.toUid && p.toUid !== p.from) picked.add(p.toUid);
  }
  const matched = new Set();
  for (const d of matches.docs) if (d.data().expiresAt > now) d.data().members.forEach((m) => matched.add(m));

  for (const d of users.docs) {
    const u = d.data();
    if (!u.email || matched.has(d.id) || suppressed.has(emailHmac(u.email))) continue;
    if (campaign === "nopicks" && (pickedAny.has(d.id) || now - (u.createdAt || 0) < DAY)) continue;
    if (campaign === "picked" && !picked.has(d.id)) continue;
    if (campaign === "hint" && !noHint.has(d.id)) continue;
    const uh = scramble("nudgeu", u.email);
    if (recent.has(uh)) continue;
    const key = sentKey(campaign, d.id);
    if (await sentBefore(key)) continue;
    out.push({ key, uid: d.id, u: uh, email: u.email, first: String(u.name || "").split(" ")[0] });
  }
  return out;
}

async function sentToday(db) {
  const snap = await db.collection("nudges").where("at", ">", nowMs() - DAY).get();
  return snap.size;
}

// A read-only look: how many people each campaign would reach right now, and how much room is left today.
export async function nudgePreview(db) {
  const used = await sentToday(db);
  const campaigns = [];
  for (const [id, c] of Object.entries(CAMPAIGNS)) campaigns.push({ id, label: c.label, eligible: (await audience(db, id)).length });
  return { campaigns, sentToday: used, capLeft: Math.max(0, DAILY_CAP() - used), cap: DAILY_CAP(), window: inSendWindow(), mail: mailConfigured() };
}

const pause = (ms) => (process.env.NUDGE_NO_DELAY ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));

// Sends the next small batch of a campaign. Slow and spread out on purpose: a handful at a time, a random pause between
// emails, inside the daytime window, under a daily cap, and it stops early if the mail service starts refusing.
export async function sendBatch(db, campaign, count) {
  if (!CAMPAIGNS[campaign]) return { error: "bad-campaign" };
  if (!mailConfigured()) return { error: "not-configured" };
  if (!inSendWindow()) return { error: "outside-hours" };
  const want = Math.max(1, Math.min(BATCH_MAX, Number(count) || BATCH_MAX));
  const room = Math.max(0, DAILY_CAP() - (await sentToday(db)));
  if (room === 0) return { error: "daily-cap" };
  const list = (await audience(db, campaign)).slice(0, Math.min(want, room));
  let sent = 0, failed = 0;
  for (const p of list) {
    if (failed >= 2) break;
    const ref = db.collection("nudges").doc(p.key);
    // Claim first, so two overlapping batches can never email the same person twice.
    const mine = await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return false;
      tx.set(ref, { c: campaign, u: p.u, at: nowMs() });
      return true;
    });
    if (!mine) continue;
    try {
      const unsub = unsubUrl(p.email);
      await sendMail({ to: p.email, ...nudgeEmail(campaign, unsub, p.first), headers: unsubHeaders(unsub) });
      sent++;
      if (campaign === "outside") await db.collection("outsideEmails").doc(p.docId).update({ nudged: true });
    } catch {
      failed++;
      await ref.delete();
    }
    if (sent + failed < list.length) await pause(1500 + crypto.randomInt(2500));
  }
  const left = (await audience(db, campaign)).length;
  return { sent, failed, left, stopped: failed >= 2 };
}

// ---------------- The anonymous picture of who picked whom ----------------
// Organizers only. Returns nothing but made-up numbers: people are "Person 1, 2, 3..." in a fresh random order every time,
// so a number can't be followed from one visit to the next, and no name, email or account id ever leaves the server.
export async function buildNetwork(db) {
  const snap = await db.collection("picks").where("active", "==", true).get();
  const edges = new Map();            // from -> Set(member uids)
  const outside = new Map();          // from -> count of picks that aren't members yet
  const people = new Set();
  for (const d of snap.docs) {
    const p = d.data();
    if (!p.from) continue;
    people.add(p.from);
    if (p.toUid && p.toUid !== p.from) {
      people.add(p.toUid);
      if (!edges.has(p.from)) edges.set(p.from, new Set());
      edges.get(p.from).add(p.toUid);
    } else if (!p.toUid) outside.set(p.from, (outside.get(p.from) || 0) + 1);
  }
  const ids = [...people];
  for (let i = ids.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const num = new Map(ids.map((u, i) => [u, i + 1]));

  const rows = [];
  let links = 0, mutualPairs = 0;
  const outDeg = {}, inDeg = new Map();
  for (const u of ids) {
    const to = [...(edges.get(u) || [])];
    const out = outside.get(u) || 0;
    links += to.length;
    for (const t of to) { inDeg.set(t, (inDeg.get(t) || 0) + 1); if (edges.get(t)?.has(u) && num.get(u) < num.get(t)) mutualPairs++; }
    const total = to.length + out;
    outDeg[total] = (outDeg[total] || 0) + (total ? 1 : 0);
    if (total) rows.push({ n: num.get(u), total, members: to.map((t) => num.get(t)).sort((a, b) => a - b), outside: out, mutual: to.filter((t) => edges.get(t)?.has(u)).map((t) => num.get(t)).sort((a, b) => a - b) });
  }
  rows.sort((a, b) => a.n - b.n);
  const received = {};
  for (const u of ids) { const k = inDeg.get(u) || 0; if (k) received[k] = (received[k] || 0) + 1; }
  const pickers = rows.length;
  return { pickers, links, mutualPairs, outsidePicks: [...outside.values()].reduce((a, b) => a + b, 0), picksMade: outDeg, picksReceived: received, rows };
}
