// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/notes.test.mjs"
import http from "node:http";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { initializeApp as initAdmin, getApps } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { getFirestore as adminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";
import { PHRASES, APPEARANCE, shownPhrase } from "../app/phrases.js";

let db, aauth, n = 0;
const sent = [];
const call = async (route, method, token, body, headers = {}) => {
  const mod = await import(`../app/api/${route}/route.js`);
  const req = new Request("http://x", { method, body: body ? JSON.stringify(body) : undefined, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
  const res = await mod[method](req);
  return { status: res.status, body: await res.json() };
};
async function student(email, name) {
  const user = await aauth.createUser({ email, emailVerified: true });
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, `n${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const token = await (await signInWithCustomToken(auth, await aauth.createCustomToken(user.uid))).user.getIdToken();
  const r = await call("join", "POST", token, { agree: true, name }, { "x-forwarded-for": "10.4." + user.uid.slice(0, 6) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { uid: user.uid, token, email };
}
const pick = (s, first, last, extra = {}) => call("crush", "POST", s.token, { action: "add", first, last, ...extra });
const rows = async (s) => (await call("crush", "POST", s.token, { action: "hints" })).body.rows;
const alerts = async (s) => (await call("crush", "POST", s.token, { action: "alerts" })).body.count;
const noId = (b) => { const { id, ...rest } = b; return rest; };

before(async () => {
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });
  db = adminDb(); aauth = adminAuth();
  process.env.APP_URL = "https://app.test";
  const mock = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { sent.push(JSON.parse(b)); res.writeHead(200); res.end("{}"); }); });
  await new Promise((r) => mock.listen(8097, r));
  process.env.RESEND_API_KEY = "test";
  process.env.MAIL_FROM = "Campus Crush <login@example.com>";
  process.env.RESEND_API_URL = "http://127.0.0.1:8097/send";
});

test("a member gets the phrase as an in-app alert and no email, even if the sender typed an email", async () => {
  sent.length = 0;
  const ann = await student("ann@lehigh.edu", "Ann Alpha");
  const bo = await student("bo@lehigh.edu", "Bo Beta");
  const r = await pick(ann, "Bo", "Beta", { email: "bo@lehigh.edu", phrase: "really funny" });
  assert.equal(r.status, 200);
  assert.equal(await alerts(bo), 1);
  const [row] = await rows(bo);
  assert.equal(row.phrase, "really funny");
  assert.equal(sent.length, 0, "no email to a member");
  assert.equal((await call("crush", "POST", ann.token, { action: "list" })).body.picks[0].phrase, "really funny");
});

test("not on the app: email only if an email was given, and the pick counts either way", async () => {
  sent.length = 0;
  const cy = await student("cy@lehigh.edu", "Cy Gamma");
  await pick(cy, "Eve", "Epsilon", { email: "eve@lehigh.edu", phrase: "so kind" });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["eve@lehigh.edu"]);
  assert.match(sent[0].subject, /Someone at your school sent you a note/);
  assert.match(sent[0].text, /thinks you.re so kind\./);
  assert.ok(!/Cy|Gamma/.test(sent[0].html + sent[0].text), "never names the sender");
  await pick(cy, "Fay", "Zeta", { phrase: "interesting" });                       // no email: nothing sent
  assert.equal(sent.length, 1);
  assert.equal((await call("crush", "POST", cy.token, { action: "list" })).body.picks.length, 2);
  // They join later and pick back: it matches
  const fay = await student("fay@lehigh.edu", "Fay Zeta");
  assert.equal((await pick(fay, "Cy", "Gamma")).body.matched, true);
});

test("the sender gets the identical answer whether the person is a member, not a member, or no email was given", async () => {
  const dee = await student("dee@lehigh.edu", "Dee Delta");
  await student("gus@lehigh.edu", "Gus Eta");
  const a = await pick(dee, "Gus", "Eta", { email: "gus@lehigh.edu", phrase: "interesting" });
  const b = await pick(dee, "Nobody", "Here", { email: "nobody@lehigh.edu", phrase: "interesting" });
  const c = await pick(dee, "Also", "Nobody", { phrase: "interesting" });
  assert.deepEqual(noId(a.body), noId(b.body));
  assert.deepEqual(noId(a.body), noId(c.body));
  assert.equal(a.status, b.status);
  assert.equal((await call("crush", "POST", dee.token, { action: "check", first: "Gus", last: "Eta" })).body.member, undefined, "the member check is gone");
});

test("Don't notify them saves the pick but tells nobody: no alert, no row, no email", async () => {
  sent.length = 0;
  const hal = await student("hal@lehigh.edu", "Hal Theta");
  const ivy = await student("ivy@lehigh.edu", "Ivy Iota");
  await pick(hal, "Ivy", "Iota", { phrase: null });
  await pick(hal, "Jo", "Outside", { email: "jo@lehigh.edu", phrase: null });
  assert.equal(await alerts(ivy), 0);
  assert.equal((await rows(ivy)).length, 0);
  assert.equal(sent.length, 0);
  const picks = (await call("crush", "POST", hal.token, { action: "list" })).body.picks;
  assert.equal(picks.length, 2);
  assert.ok(picks.every((p) => p.phrase === null));
  // and it still matches if she picks him back
  assert.equal((await pick(ivy, "Hal", "Theta")).body.matched, true);
});

test("only set phrases are accepted, and an older pick with no phrase shows as interesting", async () => {
  const kim = await student("kim@lehigh.edu", "Kim Kappa");
  const lee = await student("lee@lehigh.edu", "Lee Lambda");
  assert.equal((await pick(kim, "Lee", "Lambda", { phrase: "you are hot" })).body.error, "bad-phrase");
  assert.equal((await pick(kim, "Lee", "Lambda", { phrase: "<script>" })).body.error, "bad-phrase");
  for (const p of PHRASES) assert.ok(!/sexy|hot|body/i.test(p), p);
  await db.collection("picks").doc(`${kim.uid}_legacy`).set({ from: kim.uid, toUid: lee.uid, toEmailHash: null, toNameHash: "hh", active: true, createdAt: Date.now() });
  assert.equal((await rows(lee))[0].phrase, "interesting");
});

test("people can switch off appearance phrases, and then receive interesting instead", async () => {
  const mo = await student("mo@lehigh.edu", "Mo Mu");
  const ned = await student("ned@lehigh.edu", "Ned Nu");
  const oz = await student("oz@lehigh.edu", "Oz Xi");
  assert.deepEqual((await call("crush", "POST", ned.token, { action: "prefs" })).body, { hideLooks: false });
  await call("crush", "POST", ned.token, { action: "prefs-set", hideLooks: true });
  assert.deepEqual((await call("crush", "POST", ned.token, { action: "prefs" })).body, { hideLooks: true });
  await pick(mo, "Ned", "Nu", { phrase: "beautiful" });
  await pick(mo, "Oz", "Xi", { phrase: "beautiful" });
  assert.equal((await rows(ned))[0].phrase, "interesting");
  assert.equal((await rows(oz))[0].phrase, "beautiful");
  assert.equal(shownPhrase("really good-looking", true), "interesting");
  assert.equal(shownPhrase("so kind", true), "so kind");
  assert.ok(APPEARANCE.every((p) => PHRASES.includes(p)));
});
