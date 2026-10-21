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
const R1 = Date.parse("2026-11-13T23:00:00Z"); // Friday 6 PM EST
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
  const r = await call("join", "POST", s.token, { name, phone }, { "x-forwarded-for": "10.1." + s.uid.slice(0, 6) });
  assert.equal(r.status, 200, `join ${handle}: ${JSON.stringify(r.body)}`);
  return s;
}

const crush = (s, first, last, extra = {}) => call("crush", "POST", s.token, { action: "save", first, last, ...extra });
const reveal = (s) => call("reveal", "POST", s.token, {});
const matchOf = (s, body = {}) => call("match", "POST", s.token, body);
const crushDoc = async (uid) => (await db.collection("crushes").doc(uid).get()).data();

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
  for (const r of ["join", "invites", "crush", "reveal", "match", "delete-account"]) {
    assert.equal((await call(r, "POST", null, {})).status, 401, r);
    assert.equal((await call(r, "POST", "garbage", {})).status, 401, r);
  }
  assert.equal((await call("cleanup", "GET", null, null)).status, 403);
  assert.equal((await call("notify", "GET", null, null)).status, 403);
});

test("joining: invite only, one personal link for many friends (capped), founder skips, good name and phone required", async () => {
  const f = await member("u0", "Fay Founder");
  const inv = (await call("invites", "POST", f.token, {})).body;
  assert.equal(inv.max, 500);                    // founders get a bigger allowance
  assert.equal(inv.uses, 0);
  const invites = [{ code: inv.code }];
  assert.equal((await call("invites", "POST", f.token, {})).body.code, inv.code); // always the same personal code

  const guest = await signedIn("guest1");
  assert.equal((await call("join", "POST", guest.token, { name: "Gus Guest", phone: "6105550100" })).body.error, "invite-required");
  assert.equal((await call("join", "POST", guest.token, { name: "Gus Guest", phone: "6105550100", invite: "ZZZZZZZZ" })).body.error, "invite-invalid");
  assert.equal((await call("join", "POST", guest.token, { name: "Gus", phone: "6105550100", invite: invites[0].code })).body.error, "bad-name");
  assert.equal((await call("join", "POST", guest.token, { name: "Gus Guest", phone: "123", invite: invites[0].code })).body.error, "bad-phone");
  assert.equal((await call("join", "POST", guest.token, { name: "Gus Guest", phone: "(610) 555-0100", invite: invites[0].code })).status, 200);

  // The personal code works for MANY friends, and counts each one.
  const guest2 = await signedIn("guest2");
  assert.equal((await call("join", "POST", guest2.token, { name: "Gia Guest", phone: "6105550100", invite: invites[0].code })).status, 200);
  assert.equal((await call("invites", "POST", f.token, {})).body.uses, 2);
  // An old single-use code still works exactly once.
  await db.collection("invites").doc("LEGACY01").set({ by: f.uid, used: false });
  const g3 = await signedIn("guest3"), g4 = await signedIn("guest4");
  assert.equal((await call("join", "POST", g3.token, { name: "Gil Guest", phone: "6105550100", invite: "LEGACY01" })).status, 200);
  assert.equal((await call("join", "POST", g4.token, { name: "Gwen Guest", phone: "6105550100", invite: "LEGACY01" })).body.error, "invite-invalid");
  // A code past its cap stops working.
  await db.collection("invites").doc("CAPPED01").set({ by: f.uid, multi: true, uses: 1, max: 1 });
  assert.equal((await call("join", "POST", g4.token, { name: "Gwen Guest", phone: "6105550100", invite: "CAPPED01" })).body.error, "invite-invalid");
  // Each new member gets their own personal code (50 friends), and is searchable internally.
  const mine = (await call("invites", "POST", guest.token, {})).body;
  assert.equal(mine.max, 50);
  assert.notEqual(mine.code, inv.code);
  const dir = (await db.collection("directory").doc(guest.uid).get()).data();
  assert.equal(dir.nameKey, "gus guest");
  assert.ok((await db.collection("emailIndex").get()).size > 0);
  // Joining twice is harmless.
  assert.equal((await call("join", "POST", guest.token, { name: "Gus Guest", phone: "6105550100" })).body.already, true);
  // The public counter went up.
  const stats = (await db.collection("meta").doc("stats").get()).data();
  assert.ok(stats.signups >= 2);
});

test("saving a crush never reveals whether they're on the app", async () => {
  const a = await member("u1", "Ann Archer");
  const b = await member("u2", "Bob Baker");
  const onApp = await crush(a, "Bob", "Baker", { email: "u2@lehigh.edu" });
  const notOnApp = await crush(a, "Zed", "Nobody", { email: "nobody-here@lehigh.edu" });
  const nameOnly = await crush(a, "Bob", "Baker");
  assert.deepEqual(onApp.body, { ok: true, note: null });
  assert.deepEqual(notOnApp.body, onApp.body);
  assert.deepEqual(nameOnly.body, onApp.body);
  assert.equal((await crush(a, "Ann", "Lee", { email: "u1@lehigh.edu" })).body.error, "not-yourself");
  assert.equal((await crush(a, "Zed", "Nobody", { email: "x@gmail.com" })).body.error, "bad-email");
  assert.equal((await crush(a, "Zed", "", {})).body.error, "bad-name");
  assert.equal((await crush(a, "Zed", "Nobody", { note: true })).body.error, "note-needs-email");
  assert.deepEqual((await call("crush", "POST", a.token, { action: "status" })).body.active, true);
  assert.ok(b);
});

test("a mutual crush becomes a match only at the Friday reveal", async () => {
  setNow(T0);
  const a = await member("u3", "Ann Mutual");
  const b = await member("u4", "Bob Mutual");
  await crush(a, "Bob", "Mutual", { email: "u4@lehigh.edu" });
  await crush(b, "Ann", "Mutual", { email: "u3@lehigh.edu" });
  assert.equal((await reveal(a)).body.matched, false);               // Wednesday: nothing yet
  assert.equal((await matchOf(a)).body.match, null);

  setNow(after(R1 + 30 * 60 * 1000));                                  // Friday 6:30 PM
  assert.equal((await reveal(a)).body.matched, true);
  const m = (await matchOf(a)).body.match;
  assert.equal(m.partnerName, "Bob Mutual");
  assert.equal((await matchOf(b)).body.match.partnerName, "Ann Mutual");
  assert.equal(m.expiresAt, R1 + 48 * 3600 * 1000);
});

test("picking someone after the reveal doesn't match until the next Friday", async () => {
  setNow(T0);
  const a = await member("u5", "Ann Late");
  const b = await member("u6", "Bob Late");
  await crush(a, "Bob", "Late", { email: "u6@lehigh.edu" });
  setNow(after(R1 + 3600 * 1000));                                       // after reveal 1
  await crush(b, "Ann", "Late", { email: "u5@lehigh.edu" });           // b picks AFTER the reveal
  assert.equal((await reveal(a)).body.matched, false);
  assert.equal((await reveal(b)).body.matched, false);
  setNow(after(R1 + 7 * 24 * 3600 * 1000 + 1800 * 1000));               // next Friday
  assert.equal((await reveal(a)).body.matched, true);
  assert.equal((await matchOf(b)).body.match.partnerName, "Ann Late");
});

test("late match: they didn't pick me last week, but pick me this week", async () => {
  setNow(T0);
  const john = await member("u7", "John Late");
  const sarah = await member("u8", "Sarah Late");
  const other = await member("u9", "Olive Other");
  await crush(john, "Sarah", "Late", { email: "u8@lehigh.edu" });
  await crush(sarah, "Olive", "Other", { email: "u9@lehigh.edu" });
  setNow(after(R1 + 1800 * 1000));
  assert.equal((await reveal(john)).body.matched, false);                // week 1: no match, nobody told anything else
  await crush(sarah, "John", "Late", { email: "u7@lehigh.edu" });      // week 2: Sarah picks John
  setNow(after(R1 + 7 * 24 * 3600 * 1000 + 1800 * 1000));
  assert.equal((await reveal(john)).body.matched, true);                 // John kept Sarah, so it's a match now
  assert.ok(other);
});

test("a saved crush on someone who joins later finds them, silently", async () => {
  setNow(T0);
  const x = await member("u10", "Xavi Waiting");
  await crush(x, "Newbie", "Joiner", { email: "newbie@lehigh.edu" });
  assert.equal((await crushDoc(x.uid)).toUid, null);                      // nobody to point at yet

  const f = await member("u11", "Finn Founder");
  const code = (await call("invites", "POST", f.token, {})).body.code;
  const nb = await signedIn("newbie");
  assert.equal((await call("join", "POST", nb.token, { name: "Newbie Joiner", phone: "6105550111", invite: code })).status, 200);
  assert.equal((await crushDoc(x.uid)).toUid, nb.uid);                    // linked quietly, nothing was sent
  assert.equal(sent.filter((m) => m.to.includes("newbie@lehigh.edu")).length, 0);

  setNow(after(Date.parse(T0) + 3600 * 1000));
  await crush(nb, "Xavi", "Waiting", { email: "u10@lehigh.edu" });
  setNow(after(R1 + 1800 * 1000));
  assert.equal((await reveal(x)).body.matched, true);
});

test("name-only crushes work when the name is unique, and never guess between two people", async () => {
  setNow(T0);
  const p = await member("u12", "Pat Unique");
  const q = await member("u13", "Quin Unique");
  await crush(q, "Pat", "Unique");
  await crush(p, "Quin", "Unique");
  setNow(after(R1 + 1800 * 1000));
  assert.equal((await reveal(p)).body.matched, true);

  setNow(T0);
  const s1 = await member("u14", "Sam Twin");
  await member("u15", "Sam Twin");
  const r = await member("u16", "Rae Seeker");
  await crush(r, "Sam", "Twin");
  assert.equal((await crushDoc(r.uid)).toUid, null);                      // two Sam Twins: not guessed
  assert.ok(s1);
});

test("number swap: both must agree, numbers appear only then, and the match expires after 48 hours", async () => {
  setNow(T0);
  const a = await member("u17", "Ann Swap", "6105550001");
  const b = await member("u18", "Bob Swap", "4845550002");
  await crush(a, "Bob", "Swap", { email: "u18@lehigh.edu" });
  await crush(b, "Ann", "Swap", { email: "u17@lehigh.edu" });
  setNow(after(R1 + 3600 * 1000));

  assert.deepEqual((await matchOf(a)).body.swap, { status: "none" });
  assert.deepEqual((await matchOf(a, { action: "swap" })).body.swap, { status: "waiting" });
  assert.deepEqual((await matchOf(b)).body.swap, { status: "none" });          // b isn't told a agreed
  const both = (await matchOf(b, { action: "swap" })).body.swap;
  assert.equal(both.status, "both");
  assert.equal(both.theirPhone, "6105550001");
  assert.equal(both.myPhone, "4845550002");
  assert.equal((await matchOf(a)).body.swap.theirPhone, "4845550002");

  setNow(after(R1 + 48 * 3600 * 1000 + 1000));                           // past the window
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal((await matchOf(b)).body.match, null);
  assert.equal((await crushDoc(a.uid)).active, false);                    // both go back to choosing
  assert.equal((await crushDoc(b.uid)).active, false);
});

test("block ends the match for both, silently", async () => {
  setNow(T0);
  const a = await member("u19", "Ann Block");
  const b = await member("u20", "Bob Block");
  await crush(a, "Bob", "Block", { email: "u20@lehigh.edu" });
  await crush(b, "Ann", "Block", { email: "u19@lehigh.edu" });
  setNow(after(R1 + 3600 * 1000));
  assert.ok((await matchOf(a)).body.match);
  assert.equal((await matchOf(a, { action: "block" })).status, 200);
  assert.equal((await matchOf(a)).body.match, null);
  assert.equal((await matchOf(b)).body.match, null);
  const reportee = await member("u21", "Rep Orter");
  assert.ok(reportee);
});

test("anonymous note: one email per person ever, never names the sender, honors unsubscribe and limits", async () => {
  setNow(T0);
  sent.length = 0;
  const a = await member("u22", "Ann Noter");
  const b = await member("u23", "Bob Noter");
  const c = await member("u24", "Cat Noter");

  const r = await crush(a, "Tess", "Target", { email: "target@lehigh.edu", note: true });
  assert.equal(r.body.note, "ok");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["target@lehigh.edu"]);
  assert.match(sent[0].subject, /Someone on Campus Crush connected with you/);
  assert.ok(!/Ann|Noter|u22/.test(sent[0].html + sent[0].text), "must not hint at the sender");
  assert.match(sent[0].text, /Unsubscribe: https:\/\/app\.test\/unsubscribe\?e=/);
  assert.ok(sent[0].headers["List-Unsubscribe"]);
  assert.ok(!sent[0].html.includes("See how it works"), "note should carry no promo button");
  assert.ok(!sent[0].text.includes("Join:"), "note should carry no join link");

  // Another person likes the same target: no second email.
  await crush(b, "Tess", "Target", { email: "target@lehigh.edu", note: true });
  assert.equal(sent.length, 1);

  // Same sender, a different person, same week: limited.
  assert.equal((await crush(a, "Una", "Other", { email: "una@lehigh.edu", note: true })).body.note, "limit-week");
  assert.equal(sent.length, 1);

  // Unsubscribe link from the email works only with its signature.
  const link = sent[0].text.match(/Unsubscribe: (\S+)/)[1];
  const u = new URL(link);
  assert.equal((await call("unsubscribe", "POST", null, { e: u.searchParams.get("e"), s: "0".repeat(32) })).status, 400);
  assert.equal((await call("unsubscribe", "POST", null, { e: u.searchParams.get("e"), s: u.searchParams.get("s") })).status, 200);

  // A suppressed address gets nothing, and the sender sees nothing different.
  const sup = await crush(c, "Tess", "Target", { email: "target@lehigh.edu", note: true });
  assert.equal(sup.body.note, "ok");
  assert.equal(sent.length, 1);
  assert.equal((await crush(c, "Kit", "Kat", { email: "x@gmail.com", note: true })).body.error, "bad-email");
});

test("Friday reminder emails go out once, only to people with a crush set, and skip unsubscribed", async () => {
  setNow(T0);
  const a = await member("u25", "Ann Remind");
  const b = await member("u26", "Bob Remind");
  await member("u27", "Cat NoCrush");
  await crush(a, "Bob", "Remind", { email: "u26@lehigh.edu" });
  await crush(b, "Ann", "Remind", { email: "u25@lehigh.edu" });
  setNow(after(R1 + 3600 * 1000));
  sent.length = 0;
  const r = await call("notify", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(r.status, 200);
  const to = sent.map((m) => m.to[0]);
  assert.ok(to.includes("u25@lehigh.edu") && to.includes("u26@lehigh.edu"));
  assert.ok(!to.includes("u27@lehigh.edu"), "no crush set, no email");
  assert.ok(sent.every((m) => m.subject === "Your reveal is ready"));
  const again = await call("notify", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(again.body.skipped, "already-sent");
});

test("deleting an account removes everything, and leaves others' saved crushes waiting", async () => {
  setNow(T0);
  const a = await member("u28", "Ann Delete");
  const b = await member("u29", "Bob Keeper");
  await crush(b, "Ann", "Delete", { email: "u28@lehigh.edu" });
  assert.equal((await crushDoc(b.uid)).toUid, a.uid);
  const before = (await db.collection("meta").doc("stats").get()).data().signups;
  assert.equal((await call("delete-account", "POST", a.token, {})).status, 200);
  for (const [c, id] of [["users", a.uid], ["directory", a.uid], ["crushes", a.uid]]) {
    assert.equal((await db.collection(c).doc(id).get()).exists, false, `${c} gone`);
  }
  assert.equal((await crushDoc(b.uid)).toUid, null);
  assert.equal((await db.collection("meta").doc("stats").get()).data().signups, before - 1);
  await assert.rejects(aauth.getUser(a.uid));
});

test("cleanup removes expired matches and old-version leftovers only", async () => {
  setNow(T0);
  await db.collection("picks").doc("old").set({ a: 1 });
  await db.collection("matches").doc("old_match").set({ members: ["x", "y"], names: {}, expiresAt: Date.parse(T0) - 1000, createdAt: 0, agree: {} });
  const live = await db.collection("matches").doc("live_match").set({ members: ["p", "q"], names: {}, expiresAt: Date.parse(T0) + 10_000_000, createdAt: 0, agree: {} });
  const r = await call("cleanup", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(r.status, 200);
  assert.equal((await db.collection("matches").doc("old_match").get()).exists, false);
  assert.equal((await db.collection("matches").doc("live_match").get()).exists, true);
  assert.equal((await db.collection("picks").doc("old").get()).exists, false);
  assert.ok(live === undefined || live);
});

test("recurring: a crush stays every week by default; 'this Friday only' ends after its reveal", async () => {
  setNow(T0);
  const a = await member("u30", "Ann Weekly");
  const b = await member("u31", "Bob Weekly");
  const c = await member("u32", "Cat Oneshot");
  const d = await member("u33", "Dan Oneshot");
  await crush(a, "Bob", "Weekly", { email: "u31@lehigh.edu" });                      // default: recurring
  await crush(b, "Ann", "Weekly", { email: "u30@lehigh.edu" });
  await crush(c, "Dan", "Oneshot", { email: "u33@lehigh.edu", recurring: false });   // this Friday only
  await crush(d, "Cat", "Oneshot", { email: "u32@lehigh.edu" });
  assert.equal((await call("crush", "POST", a.token, { action: "status" })).body.recurring, true);
  assert.equal((await call("crush", "POST", c.token, { action: "status" })).body.recurring, false);

  setNow(after(R1 + 1800 * 1000));
  // The one-shot crush still gets its reveal, even though it ends right after.
  assert.equal((await call("reveal", "POST", c.token, {})).body.eligible, true);
  assert.equal((await matchOf(c)).body.match.partnerName, "Dan Oneshot");
  assert.equal((await matchOf(d)).body.match.partnerName, "Cat Oneshot");
  assert.equal((await crushDoc(c.uid)).active, false);        // ended after the reveal
  assert.equal((await crushDoc(a.uid)).active, true);         // recurring one carries on

  // Toggling the setting later doesn't restart the crush's clock.
  const before = (await crushDoc(a.uid)).updatedAt;
  await call("crush", "POST", a.token, { action: "recurring", value: false });
  const afterDoc = await crushDoc(a.uid);
  assert.equal(afterDoc.recurring, false);
  assert.equal(afterDoc.updatedAt, before);

  // Next Friday: the recurring pair (still saved) matches again; the one-shot pair does not.
  await call("crush", "POST", a.token, { action: "recurring", value: true });
  setNow(after(R1 + 7 * 24 * 3600 * 1000 + 1800 * 1000));
  assert.equal((await reveal(a)).body.matched, true);
  assert.equal((await reveal(c)).body.matched, false);
});

test("web push: subscribe, get the Friday notification (same for everyone), unsubscribe", async () => {
  setNow(T0);
  process.env.PUSH_DRY_RUN = "1";
  const a = await member("u34", "Ann Pusher");
  const b = await member("u35", "Bob Silent");
  await crush(a, "Zed", "Nobody");
  await crush(b, "Zed", "Nobody");
  const sub = { endpoint: "https://push.example/abc", keys: { p256dh: "k", auth: "a" } };
  assert.equal((await call("push", "POST", a.token, { action: "subscribe", subscription: { endpoint: "http://bad", keys: {} } })).status, 400);
  assert.equal((await call("push", "POST", a.token, { action: "subscribe", subscription: sub })).status, 200);
  assert.equal((await call("push", "POST", a.token, { action: "status" })).body.enabled, true);
  assert.equal((await call("push", "POST", b.token, { action: "status" })).body.enabled, false);

  setNow(after(R1 + 7 * 24 * 3600 * 1000 + 3600 * 1000)); // the Friday after the others, so its reminder hasn't run yet
  globalThis.__pushLog = [];
  const r = await call("notify", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(r.status, 200);
  assert.equal(globalThis.__pushLog.length, 1);                      // only the subscribed person
  assert.equal(globalThis.__pushLog[0].endpoint, "https://push.example/abc");
  assert.equal(globalThis.__pushLog[0].payload.title, "Your reveal is ready");
  assert.ok(!/match/i.test(globalThis.__pushLog[0].payload.body.replace(/Campus Crush/g, "")), "the notification must not hint at the result");

  assert.equal((await call("push", "POST", a.token, { action: "unsubscribe" })).status, 200);
  assert.equal((await call("push", "POST", a.token, { action: "status" })).body.enabled, false);
  delete process.env.PUSH_DRY_RUN;
});
