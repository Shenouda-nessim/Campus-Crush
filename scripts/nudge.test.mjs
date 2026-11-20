// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/nudge.test.mjs"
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
const T0 = "2026-11-11T17:00:00Z";        // Wednesday noon Eastern
const HOUR = 3600 * 1000;
const after = (ms) => new Date(ms).toISOString();
const setNow = (iso) => { process.env.TEST_CLOCK_OFFSET = String(Date.parse(iso) - Date.now()); };
const FOUNDERS = Array.from({ length: 40 }, (_, i) => `n${i}@lehigh.edu`);

const call = async (route, method, token, body, headers = {}) => {
  const mod = await import(`../app/api/${route}/route.js`);
  const req = new Request("http://x", {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  const res = await mod[method](req);
  return { status: res.status, body: await res.json() };
};
async function signedIn(handle) {
  const user = await aauth.createUser({ email: `${handle}@lehigh.edu`, emailVerified: true });
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, `n${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithCustomToken(auth, await aauth.createCustomToken(user.uid));
  return { uid: user.uid, token: await cred.user.getIdToken(), handle };
}
async function member(handle, name) {
  const s = await signedIn(handle);
  const r = await call("join", "POST", s.token, { agree: true, name }, { "x-forwarded-for": "10.2." + s.uid.slice(0, 6) });
  assert.equal(r.status, 200, `join ${handle}: ${JSON.stringify(r.body)}`);
  return s;
}
const pick = (s, first, last, extra = {}) => call("crush", "POST", s.token, { action: "add", first, last, ...extra });
const preview = (org) => call("nudge", "POST", org.token, { action: "preview" });
const send = (org, campaign, count) => call("nudge", "POST", org.token, { action: "send", campaign, count });
const eligible = async (org, id) => (await preview(org)).body.campaigns.find((c) => c.id === id).eligible;
const mailsTo = (addr, re) => sent.filter((m) => m.to[0] === addr && (!re || re.test(m.subject)));

let org;
before(async () => {
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });
  db = adminDb(); aauth = adminAuth();
  process.env.CRON_SECRET = "secret";
  process.env.FOUNDER_EMAILS = FOUNDERS.join(",");
  process.env.APP_URL = "https://app.test";
  process.env.NUDGE_NO_DELAY = "1";
  const mock = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { sent.push(JSON.parse(body)); res.writeHead(200); res.end("{}"); });
  });
  await new Promise((r) => mock.listen(8097, r));
  process.env.RESEND_API_KEY = "test";
  process.env.MAIL_FROM = "Campus Crush <login@example.com>";
  process.env.RESEND_API_URL = "http://127.0.0.1:8097/send";
  setNow(T0);
  org = await member("n0", "Olive Organizer");
  process.env.EVENT_ADMIN_UIDS = org.uid;
});

test("nudge tools are for organizers only", async () => {
  const other = await member("n1", "Pat Plain");
  assert.equal((await call("nudge", "POST", null, {})).status, 401);
  assert.equal((await preview(other)).status, 403);
  assert.equal((await send(other, "nopicks")).status, 403);
  assert.equal((await send(org, "everyone")).body.error, "bad-campaign");
});

test("nothing is sent by previewing, and 'nobody picked' skips people with picks and brand-new accounts", async () => {
  setNow(T0);
  const a = await member("n2", "Ann Alpha"), b = await member("n3", "Bo Beta"), c = await member("n4", "Cy Gamma");
  await pick(b, "Dee", "Delta");
  sent.length = 0;
  assert.equal((await preview(org)).status, 200);
  assert.equal(sent.length, 0);
  assert.equal(await eligible(org, "nopicks"), 0);                 // everyone joined less than a day ago
  setNow(after(Date.parse(T0) + 2 * 24 * HOUR));
  const before = await eligible(org, "nopicks");
  assert.ok(before >= 3);                                          // a, c and the others without picks, never b
  const r = await send(org, "nopicks", 10);
  assert.equal(r.status, 200);
  assert.ok(r.body.sent >= 3 && r.body.sent <= 10);
  assert.equal(mailsTo(b.handle + "@lehigh.edu").length, 0);       // b picked someone
  const m = mailsTo(a.handle + "@lehigh.edu", /on your mind/)[0];
  assert.ok(m, "Ann got the nudge");
  assert.match(m.text, /Hi Ann,/);
  assert.match(m.text, /Unsubscribe: https:\/\/app\.test\/unsubscribe/);
  assert.ok(m.headers["List-Unsubscribe"]);
  assert.ok(!/Beta|Delta|Gamma/.test(m.text + m.html), "never names anyone else");
});

test("nobody gets the same nudge twice, or two nudges in a week, or one after unsubscribing", async () => {
  const x = await member("n5", "Xan Epsilon");
  await call("crush", "POST", x.token, { action: "list" });
  setNow(after(Date.parse(T0) + 4 * 24 * HOUR));
  const first = await send(org, "nopicks", 10);
  assert.ok(mailsTo("n5@lehigh.edu").length <= 1);
  const again = await send(org, "nopicks", 10);
  assert.equal(again.body.sent, 0);                                // everyone eligible already got it
  // A week-long gap between different nudges: someone picked gets "picked" only after 7 days.
  const w = await member("n6", "Wes Zeta"), z = await member("n7", "Zoe Eta");
  setNow(after(Date.parse(T0) + 6 * 24 * HOUR));
  await pick(z, "Wes", "Zeta");
  await send(org, "nopicks", 10);                                   // Wes (no picks) is nudged now
  const wMail = mailsTo("n6@lehigh.edu").length;
  assert.equal(wMail, 1);
  const p1 = await send(org, "picked", 10);
  assert.equal(mailsTo("n6@lehigh.edu", /interesting/).length, 0, JSON.stringify(p1.body));   // too soon after his other nudge
  setNow(after(Date.parse(T0) + 14 * 24 * HOUR));
  await send(org, "picked", 10);
  const pm = mailsTo("n6@lehigh.edu", /interesting/);
  assert.equal(pm.length, 1);
  assert.ok(!/Zoe|Eta/.test(pm[0].text + pm[0].html), "never says who picked");
  // Unsubscribed people are skipped.
  const u = await member("n8", "Una Theta");
  const unsub = (await import("../app/api/_server.js")).unsubUrl("n8@lehigh.edu");
  const q = new URL(unsub).searchParams;
  assert.equal((await call("unsubscribe", "POST", null, { e: q.get("e"), s: q.get("s") })).status, 200);
  setNow(after(Date.parse(T0) + 20 * 24 * HOUR));
  await send(org, "nopicks", 10);
  assert.equal(mailsTo("n8@lehigh.edu").length, 0);
});

test("sends stay slow and inside daytime hours: batch of 10, daily cap, no night sends", async () => {
  setNow(after(Date.parse(T0) + 30 * 24 * HOUR));
  const many = [];
  for (let i = 10; i < 26; i++) many.push(await member(`n${i}`, `Many Person${"ABCDEFGHIJKLMNOP"[i - 10]}`));
  setNow(after(Date.parse(T0) + 33 * 24 * HOUR));
  sent.length = 0;
  process.env.NUDGE_DAILY_CAP = "12";
  assert.ok((await eligible(org, "nopicks")) >= 16);
  const r1 = await send(org, "nopicks", 50);                        // asking for 50 still sends at most 10
  assert.equal(r1.body.sent, 10);
  const r2 = await send(org, "nopicks", 10);
  assert.equal(r2.body.sent, 2);                                    // the day's cap of 12 leaves 2
  assert.equal((await send(org, "nopicks", 10)).body.error, "daily-cap");
  assert.equal((await preview(org)).body.capLeft, 0);
  // At 11pm Eastern nothing goes out, however much room there is.
  process.env.NUDGE_DAILY_CAP = "100";
  setNow("2026-12-20T04:00:00Z");
  assert.equal((await send(org, "nopicks", 10)).body.error, "outside-hours");
  assert.equal((await preview(org)).body.window, false);
  delete process.env.NUDGE_DAILY_CAP;
});

test("outside emails are kept locked for one follow-up, never tied to the sender, and deleted on join, unsubscribe or after 30 days", async () => {
  setNow("2027-01-12T17:00:00Z");
  sent.length = 0;
  const s = await member("n30", "Sam Sender");
  const out1 = "outsider1@lehigh.edu", out2 = "outsider2@lehigh.edu", out3 = "outsider3@lehigh.edu";
  const s2 = await member("n31", "Sue Sender"), s3 = await member("n32", "Sid Sender");
  assert.equal((await pick(s, "Olly", "Outside", { email: out1, phrase: "interesting" })).body.ok, true);
  assert.equal((await pick(s2, "Opal", "Outside", { email: out2, phrase: "interesting" })).body.ok, true);
  assert.equal((await pick(s3, "Otto", "Outside", { email: out3, phrase: "interesting" })).body.ok, true);
  const docs = (await db.collection("outsideEmails").get()).docs.map((d) => d.data());
  assert.equal(docs.length, 3);
  const dump = JSON.stringify(docs);
  assert.ok(!dump.includes("outsider") && !dump.includes(s.uid) && !dump.includes("Outside"), "stored locked, with nothing tying it to the sender");
  assert.equal(await eligible(org, "outside"), 0);                  // too soon
  // They join / unsubscribe before the follow-up
  setNow("2027-01-16T17:00:00Z");
  const joined = await signedIn("outsider1");
  assert.equal((await call("join", "POST", joined.token, { agree: true, name: "Olly Outside" }, { "x-forwarded-for": "10.9.9.9" })).status, 200);
  const q = new URL((await import("../app/api/_server.js")).unsubUrl(out2)).searchParams;
  await call("unsubscribe", "POST", null, { e: q.get("e"), s: q.get("s") });
  assert.equal((await db.collection("outsideEmails").get()).size, 1, "joining and unsubscribing delete the locked address");
  assert.equal(await eligible(org, "outside"), 1);
  sent.length = 0;
  assert.equal((await send(org, "outside", 10)).body.sent, 1);
  const m = mailsTo(out3, /Still curious/)[0];
  assert.ok(m && /last email/.test(m.text));
  assert.ok(!/Sid|Sender/.test(m.text + m.html));
  assert.equal((await send(org, "outside", 10)).body.sent, 0);      // only one follow-up, ever
  // Old locked addresses are removed by the daily cleanup.
  setNow("2027-02-20T17:00:00Z");
  assert.equal((await call("cleanup", "GET", null, null, { authorization: "Bearer secret" })).body.oldOutside, 1);
  assert.equal((await db.collection("outsideEmails").get()).size, 0);
});

test("the anonymous picture shows only made-up numbers, reshuffled every time", async () => {
  setNow("2027-03-01T17:00:00Z");
  const a = await member("n33", "Net Ann"), b = await member("n34", "Net Bob"), c = await member("n35", "Net Cat"), d = await member("n36", "Net Dan");
  await pick(a, "Net", "Bob"); await pick(a, "Net", "Cat"); await pick(a, "Zed", "Nobody");   // a picked 3: two members, one not on the app
  await pick(b, "Net", "Ann");                                       // mutual with a (they match, so a's other picks go on hold)
  await pick(c, "Net", "Dan");
  const org2 = org;
  const r = await call("stats", "POST", org2.token, {});
  assert.equal(r.status, 200);
  const net = r.body.network;
  const dump = JSON.stringify(net);
  for (const x of [a, b, c, d]) assert.ok(!dump.includes(x.uid) && !dump.includes(x.handle), "no ids or emails");
  assert.ok(!/Net|Ann|Bob|Cat|Dan|Nobody/.test(dump), "no names");
  assert.ok(net.pickers >= 3 && net.mutualPairs >= 1);
  // The numbers change from one request to the next (with 8+ people the chance of an identical shuffle is tiny).
  const again = (await call("stats", "POST", org2.token, {})).body.network;
  assert.notDeepEqual(net.rows, again.rows);
  assert.equal(r.body.notificationsOn, 0);
});

test("a hint can be added to a pick later, only by its owner, and a 'give them a hint' nudge goes to people whose picks have none", async () => {
  setNow("2027-04-01T17:00:00Z");
  const h = await member("n37", "Hal Hinter"), t = await member("n38", "Tia Target"), other = await member("n39", "Ora Other");
  const added = await pick(h, "Tia", "Target");
  assert.equal(added.status, 200);
  const id = added.body.id;
  assert.equal((await call("crush", "POST", h.token, { action: "list" })).body.picks[0].hint, "");
  // Too soon: they were just offered the hint box when they picked.
  await send(org, "hint", 10);
  assert.equal(mailsTo("n37@lehigh.edu").length, 0, "nobody is nudged the day they pick");
  setNow("2027-04-04T17:00:00Z");
  sent.length = 0;
  assert.ok((await eligible(org, "hint")) >= 1);
  assert.equal((await send(org, "hint", 10)).status, 200);
  const m = mailsTo("n37@lehigh.edu", /give them a hint/)[0];
  assert.ok(m, "Hal got the hint nudge");
  assert.ok(!/Tia|Target/.test(m.text + m.html), "never names the person he picked");
  // Adding the hint: owner only, checked like any hint, readable by the person once they're picked.
  assert.equal((await call("crush", "POST", other.token, { action: "hint-set", id, hint: "hi" })).status, 400);
  assert.equal((await call("crush", "POST", h.token, { action: "hint-set", id, hint: "see http://x.com" })).body.error, "bad-hint");
  assert.equal((await call("crush", "POST", h.token, { action: "hint-set", id, hint: "same 9am class" })).status, 200);
  assert.equal((await call("crush", "POST", h.token, { action: "list" })).body.picks[0].hint, "same 9am class");
  const rows = (await call("crush", "POST", t.token, { action: "hints" })).body.rows;
  assert.equal(rows[0].firstHint, "same 9am class");
  assert.ok(!JSON.stringify(rows).includes(h.uid));
  // With a hint on every pick, he is no longer in that audience.
  const before = await eligible(org, "hint");
  setNow("2027-04-20T17:00:00Z");
  assert.ok((await eligible(org, "hint")) <= before);
  assert.equal((await call("crush", "POST", h.token, { action: "hint-set", id, hint: "" })).status, 200);   // clearing works too
});

test("joining needs the 18+ and Terms box, and the acceptance is recorded", async () => {
  setNow("2027-05-01T17:00:00Z");
  const s = await signedIn("agreeless");
  const hdr = { "x-forwarded-for": "10.7.7.7" };
  assert.equal((await call("join", "POST", s.token, { name: "Ada Agreeless" }, hdr)).body.error, "must-agree");
  assert.equal((await call("join", "POST", s.token, { name: "Ada Agreeless", agree: "yes" }, hdr)).body.error, "must-agree");   // only a real true counts
  assert.equal((await db.collection("users").doc(s.uid).get()).exists, false);
  assert.equal((await call("join", "POST", s.token, { name: "Ada Agreeless", agree: true }, hdr)).status, 200);
  const u = (await db.collection("users").doc(s.uid).get()).data();
  assert.equal(u.termsVersion, "2026-11");
  assert.ok(u.agreedAt > 0);
});
