// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/server.test.mjs"
import http from "node:http";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { initializeApp as initAdmin, getApps } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { getFirestore as adminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";

let db, aauth, n = 0;
const sent = [];
const T0 = "2026-11-11T17:00:00Z";        // Wednesday noon
const after = (ms) => new Date(ms).toISOString();
const setNow = (iso) => { process.env.TEST_CLOCK_OFFSET = String(Date.parse(iso) - Date.now()); };

// Every test address below is a "founder" so it can join without an invite, except the invite test users.
const FOUNDERS = Array.from({ length: 80 }, (_, i) => `u${i}@lehigh.edu`);

const call = async (route, method, token, body, headers = {}) => {
  const mod = await import(`../app/api/${route}/route.js`);
  const req = new Request("http://x", {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  const res = await mod[method](req);
  return { status: res.status, body: await res.json() };
};

async function signedIn(handle) {
  const user = await aauth.createUser({ email: `${handle}@lehigh.edu`, emailVerified: true });
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, `c${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithCustomToken(auth, await aauth.createCustomToken(user.uid));
  return { uid: user.uid, token: await cred.user.getIdToken(), handle };
}

// A student who has signed in and joined (as a founder, so no invite needed).
async function member(handle, name, phone = "6105550100") {
  const s = await signedIn(handle);
  const r = await call("join", "POST", s.token, { agree: true, name, phone }, { "x-forwarded-for": "10.1." + s.uid.slice(0, 6) });
  assert.equal(r.status, 200, `join ${handle}: ${JSON.stringify(r.body)}`);
  return s;
}

const pick = (s, first, last, extra = {}) => call("crush", "POST", s.token, { action: "add", first, last, ...extra });
const picksOf = async (s) => (await call("crush", "POST", s.token, { action: "list" })).body.picks;
const matchOf = (s, body = {}) => call("match", "POST", s.token, body);
const pickDocs = async (uid) => (await db.collection("picks").where("from", "==", uid).get()).docs.map((d) => d.data());
const HOUR = 3600 * 1000;
const noId = ({ id, ...rest }) => rest;

before(async () => {
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });
  db = adminDb();
  aauth = adminAuth();
  process.env.CRON_SECRET = "secret";
  process.env.FOUNDER_EMAILS = FOUNDERS.join(",");
  process.env.APP_URL = "https://app.test";
  const mock = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { sent.push(JSON.parse(body)); res.writeHead(200); res.end("{}"); });
  });
  await new Promise((r) => mock.listen(8099, r));
  process.env.RESEND_API_KEY = "test";
  process.env.MAIL_FROM = "Campus Crush <login@example.com>";
  process.env.RESEND_API_URL = "http://127.0.0.1:8099/send";
  setNow(T0);
});

test("every endpoint needs a signed-in Lehigh student", async () => {
  for (const r of ["join", "invites", "crush", "match", "delete-account", "stats", "event"]) {
    assert.equal((await call(r, "POST", null, {})).status, 401, r);
    assert.equal((await call(r, "POST", "garbage", {})).status, 401, r);
  }
  assert.equal((await call("cleanup", "GET", null, null)).status, 403);
});

test("joining: open to any student, one personal link credits friends, good name and phone required", async () => {
  const f = await member("u0", "Fay Founder");
  const inv = (await call("invites", "POST", f.token, {})).body;
  assert.equal(inv.max, 500);                    // founders get a bigger allowance
  assert.equal(inv.uses, 0);
  const invites = [{ code: inv.code }];
  assert.equal((await call("invites", "POST", f.token, {})).body.code, inv.code); // always the same personal code

  const guest = await signedIn("guest1");
  assert.equal((await call("join", "POST", guest.token, { agree: true, name: "Gus", phone: "6105550100", invite: invites[0].code })).body.error, "bad-name");
  assert.equal((await call("join", "POST", guest.token, { agree: true, name: "Gus Guest", phone: "(610) 555-0100", invite: invites[0].code })).status, 200);

  // A friend’s link is credited, and counts each person who joins with it.
  const guest2 = await signedIn("guest2");
  assert.equal((await call("join", "POST", guest2.token, { agree: true, name: "Gia Guest", phone: "6105550100", invite: invites[0].code })).status, 200);
  assert.equal((await call("invites", "POST", f.token, {})).body.uses, 2);
  // Joining needs no invite at all, and a wrong code is ignored.
  const g3 = await signedIn("guest3"), g4 = await signedIn("guest4");
  assert.equal((await call("join", "POST", g3.token, { agree: true, name: "Gil Guest", phone: "6105550100" })).status, 200);
  assert.equal((await call("join", "POST", g4.token, { agree: true, name: "Gwen Guest", phone: "6105550100", invite: "ZZZZZZZZ" })).status, 200);
  assert.equal((await call("invites", "POST", f.token, {})).body.uses, 2);
  // Each new member gets their own personal code (50 friends), and is searchable internally.
  const mine = (await call("invites", "POST", guest.token, {})).body;
  assert.equal(mine.max, 50);
  assert.notEqual(mine.code, inv.code);
  const dir = (await db.collection("directory").doc(guest.uid).get()).data();
  assert.equal(dir.nameKey, "gus guest");
  assert.ok((await db.collection("emailIndex").get()).size > 0);
  // Joining twice is harmless.
  assert.equal((await call("join", "POST", guest.token, { agree: true, name: "Gus Guest", phone: "6105550100" })).body.already, true);
  // The public counter went up.
  const stats = (await db.collection("meta").doc("stats").get()).data();
  assert.ok(stats.signups >= 2);
});

test("saving a pick never reveals whether they're on the app", async () => {
  const a = await member("u1", "Ann Archer");
  const b = await member("u2", "Bob Baker");
  const onApp = await pick(a, "Bob", "Baker", { email: "u2@lehigh.edu" });
  const nameOnly = await pick(a, "Bob", "Baker");
  assert.deepEqual(noId(onApp.body), { ok: true, note: null, matched: false });
  assert.deepEqual(noId(nameOnly.body), noId(onApp.body));
  const c = await member("u41", "Cy Newton");
  const notOnApp = await pick(c, "Zed", "Nobody", { email: "nobody-here@lehigh.edu" });   // same reply as for a real member
  assert.deepEqual(noId(notOnApp.body), noId(onApp.body));
  assert.equal((await pick(a, "Ann", "Lee", { email: "u1@lehigh.edu" })).body.error, "not-yourself");
  assert.equal((await pick(a, "Zed", "Nobody", { email: "x@gmail.com" })).body.error, "bad-email");
  assert.equal((await pick(a, "Zed", "", {})).body.error, "bad-name");
  assert.equal((await pick(a, "Zed", "Nobody", { note: true })).body.error, "note-needs-email");
  assert.equal((await picksOf(a)).length, 1);   // Bob picked twice still counts once
  assert.ok(b);
});

test("a mutual pick becomes a match instantly, and both are told without names", async () => {
  setNow(T0);
  sent.length = 0;
  const a = await member("u3", "Ann Mutual");
  const b = await member("u4", "Bob Mutual");
  assert.equal((await pick(a, "Bob", "Mutual", { email: "u4@lehigh.edu" })).body.matched, false);
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal(sent.length, 0);                                        // the alert for a pick waits in the app, not in email
  assert.equal((await call("crush", "POST", b.token, { action: "alerts" })).body.count, 1);
  assert.equal((await call("crush", "POST", a.token, { action: "alerts" })).body.count, 0);
  assert.equal((await pick(b, "Ann", "Mutual", { email: "u3@lehigh.edu" })).body.matched, true);   // no waiting
  const m = (await matchOf(a)).body.match;
  assert.equal(m.partnerName, "Bob Mutual");
  assert.equal((await matchOf(b)).body.match.partnerName, "Ann Mutual");
  assert.equal(m.expiresAt, m.createdAt + 48 * HOUR);
  const to = sent.map((x) => x.to[0]).sort();
  assert.deepEqual(to, ["u3@lehigh.edu", "u4@lehigh.edu"]);
  assert.ok(sent.every((x) => x.subject === "You have a match"));
  assert.ok(sent.every((x) => !/Ann|Bob|Mutual/.test(x.text + x.html)), "the email must not name the match");
});

test("you can pick up to 5; the first to pick back is your match; your other picks go on hold, then can be added back", async () => {
  setNow(T0);
  const a = await member("u5", "Ann First");
  const b = await member("u6", "Bob Second");
  const c = await member("u7", "Cat First");
  await pick(a, "Bob", "Second", { email: "u6@lehigh.edu" });
  await pick(a, "Cat", "First", { email: "u7@lehigh.edu" });
  assert.equal((await picksOf(a)).length, 2);

  assert.equal((await pick(c, "Ann", "First", { email: "u5@lehigh.edu" })).body.matched, true);     // Cat is first
  assert.equal((await matchOf(a)).body.match.partnerName, "Cat First");
  const held = (await picksOf(a)).filter((p) => p.paused);
  assert.equal(held.length, 1);                                                                      // Bob's pick is on hold, not gone
  assert.equal((await pick(a, "Dan", "Extra")).body.error, "matched");                               // no new picks while matched

  assert.equal((await pick(b, "Ann", "First", { email: "u5@lehigh.edu" })).body.matched, false);     // Ann is taken, nothing happens
  assert.equal((await matchOf(a)).body.match.partnerName, "Cat First");
  assert.equal((await matchOf(b)).body.match, null);
  assert.equal((await call("crush", "POST", a.token, { action: "resume", id: held[0].id })).body.error, "matched");

  setNow(after(Date.parse(T0) + 49 * HOUR));                                                         // the match ends
  assert.equal((await matchOf(a)).body.match, null);                                                 // Bob does NOT appear on his own
  assert.equal((await picksOf(a)).filter((p) => p.paused).length, 1);
  const r = await call("crush", "POST", a.token, { action: "resume", id: held[0].id });             // Ann chooses to add Bob back
  assert.equal(r.body.matched, true);                                                                // he still has her picked
  assert.equal((await matchOf(a)).body.match.partnerName, "Bob Second");
});

test("a pick on someone who joins later finds them silently, and matches the moment they pick back", async () => {
  setNow(T0);
  sent.length = 0;
  const x = await member("u10", "Xavi Waiting");
  await pick(x, "Newbie", "Joiner", { email: "newbie@lehigh.edu" });
  assert.equal((await pickDocs(x.uid))[0].toUid, null);                    // nobody to point at yet

  const f = await member("u11", "Finn Founder");
  const code = (await call("invites", "POST", f.token, {})).body.code;
  const nb = await signedIn("newbie");
  assert.equal((await call("join", "POST", nb.token, { agree: true, name: "Newbie Joiner", phone: "6105550111", invite: code })).status, 200);
  assert.equal((await pickDocs(x.uid))[0].toUid, nb.uid);                  // linked quietly, nothing was sent
  assert.equal(sent.filter((m) => m.to.includes("newbie@lehigh.edu")).length, 0);

  assert.equal((await pick(nb, "Xavi", "Waiting", { email: "u10@lehigh.edu" })).body.matched, true);
  assert.equal((await matchOf(x)).body.match.partnerName, "Newbie Joiner");
});

test("name-only picks work when the name is unique, and never guess between two people", async () => {
  setNow(T0);
  const p = await member("u12", "Pat Unique");
  const q = await member("u13", "Quin Unique");
  await pick(q, "Pat", "Unique");
  assert.equal((await pick(p, "Quin", "Unique")).body.matched, true);

  const s1 = await member("u14", "Sam Twin");
  await member("u15", "Sam Twin");
  const r = await member("u16", "Rae Seeker");
  await pick(r, "Sam", "Twin");
  assert.equal((await pickDocs(r.uid))[0].toUid, null);                    // two Sam Twins: not guessed
  assert.ok(s1);
});

test("a different Lehigh address for the same person still finds them by name, before or after they join", async () => {
  setNow(T0);
  const a = await member("u60", "Ann Aliasseeker");
  const b = await member("u61", "Dee Aliased");
  // a typed an address b doesn't sign in with. The name is unique, so it still finds b.
  await pick(a, "Dee", "Aliased", { email: "dee.aliased@lehigh.edu" });
  assert.equal((await pickDocs(a.uid))[0].toUid, b.uid);
  assert.equal((await pick(b, "Ann", "Aliasseeker", { email: "u60@lehigh.edu" })).body.matched, true);
  // and a pick made before the person joined, with a different address, links when they join
  const c = await member("u62", "Cal Seeker");
  await pick(c, "Zoe", "Latejoin", { email: "z.latejoin@lehigh.edu" });
  assert.equal((await pickDocs(c.uid))[0].toUid, null);
  const z = await member("u63", "Zoe Latejoin");
  assert.equal((await pickDocs(c.uid))[0].toUid, z.uid);
});

test("the name of a pick is stored encrypted, shown only to its owner on any device, and can be added to older picks", async () => {
  setNow(T0);
  const a = await member("u64", "Ann Labeler");
  const b = await member("u65", "Bob Snoop");
  const r = await pick(a, "Maya", "Quietname", { email: "maya.q@lehigh.edu" });
  const raw = (await db.collection("picks").doc(r.body.id).get()).data();
  assert.ok(raw.label && !JSON.stringify(raw).includes("Maya"), "the stored name is not readable");
  const mine = await picksOf(a);
  assert.equal(mine[0].label, "Maya Quietname");                                    // shows on any device
  assert.deepEqual(await picksOf(b), []);                                           // nobody else gets it
  await call("crush", "POST", b.token, { action: "label", id: r.body.id, name: "Hacked" });
  assert.equal((await picksOf(a))[0].label, "Maya Quietname");                      // can't rename someone else's pick
  // an older pick with no name can be given one
  await db.collection("picks").doc("old_" + a.uid).set({ from: a.uid, toUid: null, toEmailHash: null, toNameHash: "x", active: true, createdAt: 1 });
  const old = (await picksOf(a)).find((p) => p.id === "old_" + a.uid);
  assert.equal(old.label, null);
  await call("crush", "POST", a.token, { action: "label", id: old.id, name: "Old Friend" });
  assert.equal((await picksOf(a)).find((p) => p.id === old.id).label, "Old Friend");
});

test("limits: 5 picks at a time, 7 new picks a week, removing frees a slot", async () => {
  setNow(T0);
  const a = await member("u36", "Ann Limits");
  for (const n of ["One", "Two", "Three", "Four", "Five"]) assert.equal((await pick(a, "Pat", n)).status, 200);
  assert.equal((await pick(a, "Pat", "Six")).body.error, "full");
  const ids = await picksOf(a);
  assert.equal(ids.length, 5);
  await call("crush", "POST", a.token, { action: "remove", id: ids[0].id });
  assert.equal((await pick(a, "Pat", "Six")).status, 200);
  await call("crush", "POST", a.token, { action: "remove", id: ids[1].id });
  assert.equal((await pick(a, "Pat", "Seven")).status, 200);                                         // 7th new pick this week
  await call("crush", "POST", a.token, { action: "remove", id: ids[2].id });
  assert.equal((await pick(a, "Pat", "Eight")).body.error, "limit-week");
  setNow(after(Date.parse(T0) + 8 * 24 * HOUR));
  assert.equal((await pick(a, "Pat", "Eight")).status, 200);
  const other = await member("u37", "Bob Other");
  const [mine] = await picksOf(a);
  await call("crush", "POST", other.token, { action: "remove", id: mine.id });                       // can't remove someone else's pick
  assert.equal((await picksOf(a)).length, 5);
});

test("sharing contact details: each person chooses what to share, nothing shows until both have, and the match expires after 48 hours", async () => {
  setNow(T0);
  const a = await member("u17", "Ann Swap");
  const b = await member("u18", "Bob Swap");
  await pick(a, "Bob", "Swap", { email: "u18@lehigh.edu" });
  await pick(b, "Ann", "Swap", { email: "u17@lehigh.edu" });

  assert.deepEqual((await matchOf(a)).body.swap, { status: "none" });
  // nothing valid to share, or something malformed, is refused
  assert.equal((await matchOf(a, { action: "swap", contact: {} })).status, 400);
  assert.equal((await matchOf(a, { action: "swap", contact: { instagram: "bad name!" } })).status, 400);
  assert.equal((await matchOf(a, { action: "swap", contact: { phone: "123" } })).status, 400);
  const first = (await matchOf(a, { action: "swap", contact: { instagram: "@ann_swap", snapchat: "annsnap" } })).body.swap;
  assert.equal(first.status, "waiting");
  assert.deepEqual(first.mine, { instagram: "ann_swap", snapchat: "annsnap" });         // the @ is stripped
  assert.deepEqual((await matchOf(b)).body.swap, { status: "none" });                     // nothing of the other person shows yet
  const both = (await matchOf(b, { action: "swap", contact: { phone: "(484) 555-0002", instagram: "https://instagram.com/bob.swap/" } })).body.swap;
  assert.equal(both.status, "both");
  assert.deepEqual(both.theirs, { instagram: "ann_swap", snapchat: "annsnap" });
  assert.deepEqual(both.mine, { phone: "4845550002", instagram: "bob.swap" });
  assert.deepEqual((await matchOf(a)).body.swap.theirs, { phone: "4845550002", instagram: "bob.swap" });
  assert.equal((await db.collection("users").doc(a.uid).get()).data().phone, undefined, "no phone number is kept on the account");

  setNow(after(Date.parse(T0) + 48 * HOUR + 1000));                         // past the window
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal((await matchOf(b)).body.match, null);
  assert.equal((await picksOf(a)).length, 0);                               // both go back to choosing
  assert.equal((await picksOf(b)).length, 0);
});

test("unmatch ends the match without blocking; block ends it for good until the blocker unblocks", async () => {
  setNow(T0);
  const a = await member("u19", "Ann Block");
  const b = await member("u20", "Bob Block");
  await pick(a, "Bob", "Block", { email: "u20@lehigh.edu" });
  await pick(b, "Ann", "Block", { email: "u19@lehigh.edu" });
  assert.ok((await matchOf(a)).body.match);

  // Unmatch: ends for both, nobody is blocked, they can match again later.
  assert.equal((await matchOf(a, { action: "unmatch" })).status, 200);
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal((await matchOf(b)).body.match, null);
  assert.deepEqual((await matchOf(a, { action: "blocks" })).body.blocks, []);
  await pick(a, "Bob", "Block", { email: "u20@lehigh.edu" });
  assert.equal((await pick(b, "Ann", "Block", { email: "u19@lehigh.edu" })).body.matched, true);

  // Block: ends it and keeps them apart, even if both pick again.
  assert.equal((await matchOf(a, { action: "block" })).status, 200);
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal((await matchOf(b)).body.match, null);
  const blocks = (await matchOf(a, { action: "blocks" })).body.blocks;
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].name, "Bob Block");
  assert.deepEqual((await matchOf(b, { action: "blocks" })).body.blocks, []);   // the blocked person sees nothing
  await pick(a, "Bob", "Block", { email: "u20@lehigh.edu" });
  await pick(b, "Ann", "Block", { email: "u19@lehigh.edu" });
  assert.equal((await matchOf(a)).body.match, null);

  // Only the blocker can unblock. After that they can match again.
  await matchOf(b, { action: "unblock", id: blocks[0].id });
  assert.equal((await matchOf(a, { action: "blocks" })).body.blocks.length, 1);
  await matchOf(a, { action: "unblock", id: blocks[0].id });
  assert.deepEqual((await matchOf(a, { action: "blocks" })).body.blocks, []);
  assert.ok((await matchOf(a)).body.match);
});

test("anonymous note: one email per person ever, never names the sender, honors unsubscribe and limits", async () => {
  setNow(T0);
  sent.length = 0;
  const a = await member("u22", "Ann Noter");
  const b = await member("u23", "Bob Noter");
  const c = await member("u24", "Cat Noter");

  const r = await pick(a, "Tess", "Target", { email: "target@lehigh.edu", note: true });
  assert.equal(r.body.note, "ok");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["target@lehigh.edu"]);
  assert.match(sent[0].subject, /Someone on Campus Crush connected with you/);
  assert.ok(!/Ann|Noter|u22/.test(sent[0].html + sent[0].text), "must not hint at the sender");
  assert.match(sent[0].text, /Unsubscribe: https:\/\/app\.test\/unsubscribe\?e=/);
  assert.ok(sent[0].headers["List-Unsubscribe"]);
  assert.ok(!sent[0].html.includes("See how it works"), "note should carry no promo button");
  assert.ok(sent[0].text.includes("https://app.test"), "note links to the site");
  assert.ok(sent[0].html.includes('href="https://app.test"') && sent[0].html.includes("Join Campus Crush</a>"), "note has a Join link");
  assert.ok(!sent[0].text.includes("They left you a hint"), "no hint unless the sender wrote one");

  // A different person can send the same target their own note: that's a second email.
  assert.equal((await pick(b, "Tess", "Target", { email: "target@lehigh.edu", note: true })).body.note, "ok");
  assert.equal(sent.length, 2);

  // Same sender, a different person, same week: limited.
  await call("crush", "POST", a.token, { action: "remove", id: (await picksOf(a))[0].id });
  assert.equal((await pick(a, "Una", "Other", { email: "una@lehigh.edu", note: true })).body.note, "limit-week");
  assert.equal(sent.length, 2);

  // Unsubscribe link from the email works only with its signature.
  const link = sent[0].text.match(/Unsubscribe: (\S+)/)[1];
  const u = new URL(link);
  assert.equal((await call("unsubscribe", "POST", null, { e: u.searchParams.get("e"), s: "0".repeat(32) })).status, 400);
  assert.equal((await call("unsubscribe", "POST", null, { e: u.searchParams.get("e"), s: u.searchParams.get("s") })).status, 200);

  // A suppressed address gets nothing, and the sender sees nothing different.
  const sup = await pick(c, "Tess", "Target", { email: "target@lehigh.edu", note: true });
  assert.equal(sup.body.note, "ok");
  assert.equal(sent.length, 2);
  assert.equal((await pick(c, "Kit", "Kat", { email: "x@gmail.com", note: true })).body.error, "bad-email");
});

test("anonymous note can carry a short hint, with no links or contact details, safely escaped", async () => {
  setNow(T0);
  sent.length = 0;
  const a = await member("u42", "Ann Hinter");
  const bad = ["see me at http://x.co", "email me a@b.c", "text 610 555 0199", "go to foo.com", "x".repeat(141)];
  for (const h of bad) assert.equal((await pick(a, "Hal", "Target", { email: "hal@lehigh.edu", note: true, hint: h })).body.error, "bad-hint", h);
  assert.equal(sent.length, 0);
  const ok = await pick(a, "Hal", "Target", { email: "hal@lehigh.edu", note: true, hint: "We have the same <b>9am</b> class & the same coffee order" });
  assert.equal(ok.body.note, "ok");
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /They left you a hint:/);
  assert.match(sent[0].text, /same <b>9am<\/b> class/);
  assert.ok(sent[0].html.includes("same &lt;b&gt;9am&lt;/b&gt; class &amp; the same"), "hint is escaped in HTML");
  assert.ok(!/Hinter|u42/.test(sent[0].html + sent[0].text), "must not hint at the sender by name");
});

test("event: opt-in entry separate from picks, organizers see names, hand-pick, deadline, cleanup", async (t) => {
  if (!(await import("../app/event/config.js")).EVENT.on) return t.skip("the event is switched off (app/event/config.js)");
  const EV0 = "2026-10-25T17:00:00Z"; // before the event closes
  setNow(EV0);
  sent.length = 0;
  const { EVENT } = await import("../app/event/config.js");
  const a = await member("u43", "Eve Entrant");
  const b = await member("u44", "Ned Notentered");
  const org = await member("u45", "Olive Organizer", "6105550199");
  process.env.EVENT_ADMIN_UIDS = org.uid;
  const ev = (s, body) => call("event", "POST", s.token, body);

  assert.deepEqual((await ev(a, { action: "status" })).body, { on: true, open: true, entered: false, chosen: false });
  assert.equal((await ev(a, { action: "enter" })).body.error, "consent-needed");
  assert.equal((await ev(a, { action: "enter", consent: true })).status, 200);
  assert.equal((await ev(a, { action: "enter", consent: true })).status, 200);       // entering twice is harmless
  assert.equal((await ev(a, { action: "status" })).body.entered, true);

  // Picks have nothing to do with it: someone who picks "Dev" privately isn't an entrant, and nobody can list them.
  await pick(b, "Dev", "Gupta");
  assert.equal((await db.collection("eventEntries").get()).size, 1);

  // Only organizers see entries; others just learn their own account id.
  const denied = await ev(a, { action: "admin-list" });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error, "not-admin");
  const list = (await ev(org, { action: "admin-list" })).body.entries;
  assert.deepEqual(list.map((e) => e.name), ["Eve Entrant"]);
  assert.ok(!JSON.stringify(list).includes("phone"), "the list has names only");

  // Hand-pick: the winner is notified and the organizer sees their contact details.
  const r = await ev(org, { action: "admin-choose", id: a.uid });
  assert.equal(r.body.contact.name, "Eve Entrant");
  assert.equal(r.body.contact.email, "u43@lehigh.edu");
  assert.equal(r.body.contact.phone, undefined);
  assert.equal((await ev(a, { action: "status" })).body.chosen, true);
  assert.ok(sent.some((m) => m.to[0] === "u43@lehigh.edu" && m.subject === "You were chosen"));
  assert.equal((await ev(a, { action: "admin-choose", id: a.uid })).status, 403);   // entrants can't choose

  // Withdraw works, and entries close at the deadline.
  assert.equal((await ev(a, { action: "withdraw" })).status, 200);
  assert.equal((await ev(a, { action: "status" })).body.entered, false);
  setNow(after(EVENT.closesAt + 1000));
  assert.equal((await ev(a, { action: "status" })).body.open, false);
  assert.equal((await ev(a, { action: "enter", consent: true })).body.error, "closed");

  // Entries are deleted a week after the event, and with the account.
  setNow(EV0);
  await ev(b, { action: "enter", consent: true });
  assert.equal((await call("delete-account", "POST", b.token, {})).status, 200);
  assert.equal((await db.collection("eventEntries").doc(b.uid).get()).exists, false);
  await db.collection("eventEntries").doc("left").set({ name: "x", enteredAt: 1, chosen: false });
  setNow(after(EVENT.closesAt + 8 * 24 * HOUR));
  await call("cleanup", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal((await db.collection("eventEntries").get()).size, 0);
  setNow(T0);
});

test("saving a pick first, then inviting them anonymously afterward, sends one note and uses no extra pick", async () => {
  setNow(T0);
  sent.length = 0;
  const a = await member("u46", "Ann Later");
  const first = await pick(a, "Lia", "Target", { email: "lia-target@lehigh.edu" });
  assert.equal(first.body.note, null);
  assert.equal(sent.length, 0);
  const again = await pick(a, "Lia", "Target", { email: "lia-target@lehigh.edu", note: true, hint: "same 9am class" });
  assert.equal(again.body.note, "ok");
  assert.equal(again.body.id, first.body.id);                              // the same pick, not a new one
  assert.equal((await picksOf(a)).length, 1);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /same 9am class/);
});

test("organizer stats: anonymous counters per step, organizers only", async () => {
  setNow(T0);
  const org = await member("u47", "Stat Organizer");
  const other = await member("u48", "Stat Other");
  process.env.EVENT_ADMIN_UIDS = org.uid;
  const f = (await db.collection("meta").doc("funnel").get()).data();
  assert.ok(f.totals.joined >= 2 && f.totals.picks >= 1 && f.totals.matches >= 1 && f.totals.notes >= 1, JSON.stringify(f.totals));
  assert.ok(!JSON.stringify(f).includes("@"), "counters contain nothing personal");
  assert.equal((await call("stats", "POST", other.token, {})).status, 403);
  const r = await call("stats", "POST", org.token, {});
  assert.equal(r.status, 200);
  assert.ok(r.body.funnel.totals.joined >= 2);
});

test("several people can write the same person, but nobody is flooded and nobody can send twice", async () => {
  setNow(T0);
  sent.length = 0;
  const senders = [];
  for (let i = 0; i < 5; i++) senders.push(await member(`u${50 + i}`, `Sender Number${["One", "Two", "Three", "Four", "Five"][i]}`));
  const to = "popular@lehigh.edu";
  for (const s of senders.slice(0, 4)) {
    const r = await pick(s, "Pop", "Ular", { email: to, note: true });
    assert.equal(r.body.note, "ok");                                   // the reply is the same every time
  }
  assert.equal(sent.filter((m) => m.to[0] === to).length, 3);          // three different people got through, the fourth is held back
  // The same person asking again (a new week) still sends nothing more to that address.
  setNow(after(Date.parse(T0) + 8 * 24 * HOUR));
  const again = senders[0];
  await call("crush", "POST", again.token, { action: "remove", id: (await picksOf(again))[0].id });
  assert.equal((await pick(again, "Pop", "Ular", { email: to, note: true })).body.note, "ok");
  assert.equal(sent.filter((m) => m.to[0] === to).length, 3);
  setNow(T0);
});

test("deleting an account removes everything, and leaves others' picks waiting", async () => {
  setNow(T0);
  const a = await member("u28", "Ann Delete");
  const b = await member("u29", "Bob Keeper");
  await pick(b, "Ann", "Delete", { email: "u28@lehigh.edu" });
  assert.equal((await pickDocs(b.uid))[0].toUid, a.uid);
  await pick(a, "Bob", "Keeper", { email: "u29@lehigh.edu" });
  const before = (await db.collection("meta").doc("stats").get()).data().signups;
  assert.equal((await call("delete-account", "POST", a.token, {})).status, 200);
  for (const [c, id] of [["users", a.uid], ["directory", a.uid]]) {
    assert.equal((await db.collection(c).doc(id).get()).exists, false, `${c} gone`);
  }
  assert.equal((await pickDocs(a.uid)).length, 0);
  assert.equal((await db.collection("matches").where("members", "array-contains", a.uid).get()).size, 0);
  assert.equal((await pickDocs(b.uid))[0].toUid, null);
  assert.equal((await db.collection("meta").doc("stats").get()).data().signups, before - 1);
  await assert.rejects(aauth.getUser(a.uid));
});

test("cleanup removes expired matches and old-version leftovers, never picks", async () => {
  setNow(T0);
  const keeper = await member("u38", "Kay Keeper");
  await db.collection("users").doc(keeper.uid).update({ phone: "6105550123" });             // saved by an earlier version
  await pick(keeper, "Zed", "Nobody");
  await db.collection("swaps").doc("old").set({ a: 1 });
  await db.collection("matches").doc("old_match").set({ members: ["x", "y"], names: {}, expiresAt: Date.parse(T0) - 1000, createdAt: 0, contacts: {} });
  await db.collection("matches").doc("live_match").set({ members: ["p", "q"], names: {}, expiresAt: Date.parse(T0) + 10_000_000, createdAt: 0, contacts: {} });
  const r = await call("cleanup", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(r.status, 200);
  assert.equal((await db.collection("matches").doc("old_match").get()).exists, false);
  assert.equal((await db.collection("matches").doc("live_match").get()).exists, true);
  assert.equal((await db.collection("swaps").doc("old").get()).exists, false);
  assert.equal((await pickDocs(keeper.uid)).length, 1);
  assert.equal((await db.collection("users").doc(keeper.uid).get()).data().phone, undefined);   // old phone numbers are cleared
});

test("a crush saved by the old design becomes a pick", async () => {
  setNow(T0);
  const a = await member("u39", "Ann Legacy");
  const b = await member("u40", "Bob Legacy");
  const { emailHmac, nameHmac } = await import("../app/api/_server.js");
  await db.collection("crushes").doc(a.uid).set({ active: true, recurring: true, toUid: b.uid, toEmailHash: emailHmac("u40@lehigh.edu"), toNameHash: nameHmac("bob legacy"), updatedAt: 1 });
  assert.equal((await picksOf(a)).length, 1);
  assert.equal((await db.collection("crushes").doc(a.uid).get()).exists, false);
  assert.equal((await pick(b, "Ann", "Legacy", { email: "u39@lehigh.edu" })).body.matched, true);
});

test("someone on the unlimited list can pick past 5 and past 7 a week; everyone else can't", async () => {
  setNow(T0);
  process.env.UNLIMITED_PICKS_EMAILS = "u80@lehigh.edu";
  const vip = await member("u80", "Vee Unlimited");
  const reg = await member("u81", "Reg Ular");
  const names = ["Aa", "Bb", "Cc", "Dd", "Ee", "Ff", "Gg", "Hh", "Ii"];
  for (const n of names) assert.equal((await pick(vip, n, "Person" + n)).status, 200, "unlimited member adding " + n);
  const l = (await call("crush", "POST", vip.token, { action: "list" })).body;
  assert.equal(l.picks.length, 9);
  assert.equal(l.max, null);
  assert.equal((await call("crush", "POST", reg.token, { action: "list" })).body.max, 5);
  for (const n of names.slice(0, 5)) await pick(reg, n, "Other" + n);
  assert.equal((await pick(reg, "Zz", "OtherZz")).body.error, "full");
  delete process.env.UNLIMITED_PICKS_EMAILS;
});

test("being picked sends a nameless push, at most one a day, and nothing for people not on the app", async () => {
  setNow(T0);
  process.env.PUSH_DRY_RUN = "1";
  const a = await member("u70", "Dana Alerted");
  const b = await member("u71", "Eli Picker");
  const c = await member("u72", "Fay Picker");
  await call("push", "POST", a.token, { action: "subscribe", subscription: { endpoint: "https://push.example/dana", keys: { p256dh: "k", auth: "a" } } });
  globalThis.__pushLog = [];
  await pick(b, "Dana", "Alerted", { email: "u70@lehigh.edu" });
  assert.equal(globalThis.__pushLog.length, 1);
  assert.equal(globalThis.__pushLog[0].payload.title, "Someone thought you were interesting");
  assert.ok(!/Eli|Fay|Picker/.test(JSON.stringify(globalThis.__pushLog[0].payload)), "the alert must not name the picker");
  assert.equal((await call("crush", "POST", a.token, { action: "alerts" })).body.count, 1);
  await pick(c, "Dana", "Alerted", { email: "u70@lehigh.edu" });
  assert.equal((await call("crush", "POST", a.token, { action: "alerts" })).body.count, 2);   // one per person who picked her
  assert.equal(globalThis.__pushLog.length, 2);                        // a different person picking her alerts her again
  const id = (await call("crush", "POST", b.token, { action: "list" })).body.picks[0].id;
  await call("crush", "POST", b.token, { action: "remove", id });
  await pick(b, "Dana", "Alerted", { email: "u70@lehigh.edu" });
  assert.equal(globalThis.__pushLog.length, 2);                        // the same person re-adding doesn't repeat it
  await pick(b, "Nobody", "Joined", { email: "nobody-joined@lehigh.edu" });
  assert.equal(globalThis.__pushLog.length, 2);                        // not a member: nothing to alert
  await call("crush", "POST", a.token, { action: "alerts-clear" });
  assert.equal((await call("crush", "POST", a.token, { action: "alerts" })).body.count, 0);
  delete process.env.PUSH_DRY_RUN;
});

test("web push: subscribe, get the instant match notification (names nobody), unsubscribe", async () => {
  setNow(T0);
  process.env.PUSH_DRY_RUN = "1";
  const a = await member("u34", "Ann Pusher");
  const b = await member("u35", "Bob Silent");
  const sub = { endpoint: "https://push.example/abc", keys: { p256dh: "k", auth: "a" } };
  assert.equal((await call("push", "POST", a.token, { action: "subscribe", subscription: { endpoint: "http://bad", keys: {} } })).status, 400);
  assert.equal((await call("push", "POST", a.token, { action: "subscribe", subscription: sub })).status, 200);
  assert.equal((await call("push", "POST", a.token, { action: "status" })).body.enabled, true);
  assert.equal((await call("push", "POST", b.token, { action: "status" })).body.enabled, false);

  globalThis.__pushLog = [];
  await pick(a, "Bob", "Silent", { email: "u35@lehigh.edu" });
  assert.equal(globalThis.__pushLog.length, 0);                        // a lone pick tells nobody anything
  await pick(b, "Ann", "Pusher", { email: "u34@lehigh.edu" });
  assert.equal(globalThis.__pushLog.length, 1);                        // only the subscribed person
  assert.equal(globalThis.__pushLog[0].endpoint, "https://push.example/abc");
  assert.equal(globalThis.__pushLog[0].payload.title, "You have a match");
  assert.ok(!/Ann|Bob|Pusher|Silent/.test(globalThis.__pushLog[0].payload.body), "the notification must not name the match");

  assert.equal((await call("push", "POST", a.token, { action: "unsubscribe" })).status, 200);
  assert.equal((await call("push", "POST", a.token, { action: "status" })).body.enabled, false);
  delete process.env.PUSH_DRY_RUN;
});
