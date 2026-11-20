// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/schools.test.mjs"
import http from "node:http";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { initializeApp as initAdmin, getApps } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { getFirestore as adminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";
import { LEGACY_SCHOOL, isCollegeEmail, sameSchool, schoolOf, scopedKey } from "../app/schools.js";

// ---------- The mapping itself (no database needed) ----------
test("schoolOf: college emails map to their main .edu domain, subdomains join the same school, everything else is rejected", () => {
  assert.equal(schoolOf("ann@lehigh.edu"), "lehigh.edu");
  assert.equal(schoolOf("ann@student.lehigh.edu"), "lehigh.edu");
  assert.equal(schoolOf("ann@mail.cs.lehigh.edu"), "lehigh.edu");
  assert.equal(schoolOf("  ANN@Lehigh.EDU "), "lehigh.edu");
  assert.equal(schoolOf("kim@stanford.edu"), "stanford.edu");           // not listed anywhere: still its own school
  assert.equal(schoolOf("kim@alumni.stanford.edu"), "stanford.edu");
  for (const bad of ["a@gmail.com", "a@lehigh.edu.evil.com", "a@lehigh.edux", "a@edu", "a@.edu", "lehigh.edu", "", null, undefined, "a b@lehigh.edu"]) {
    assert.equal(schoolOf(bad), null, String(bad));
    assert.equal(isCollegeEmail(bad), false, String(bad));
  }
  assert.ok(sameSchool("a@lehigh.edu", "b@student.lehigh.edu"));
  assert.ok(!sameSchool("a@lehigh.edu", "b@stanford.edu"));
  assert.ok(!sameSchool("a@gmail.com", "b@gmail.com"), "two non-college addresses are never 'the same school'");
});

test("scopedKey: the original school keeps its stored keys; every other school is kept apart", () => {
  assert.equal(scopedKey(LEGACY_SCHOOL, "ann lee"), "ann lee");
  assert.equal(scopedKey("stanford.edu", "ann lee"), "stanford.edu|ann lee");
  assert.notEqual(scopedKey("stanford.edu", "ann lee"), scopedKey("mit.edu", "ann lee"));
});

// ---------- Across schools, with the real routes ----------
let db, aauth, n = 0;
const sent = [];
const T0 = "2026-11-11T17:00:00Z";
const setNow = (iso) => { process.env.TEST_CLOCK_OFFSET = String(Date.parse(iso) - Date.now()); };

const call = async (route, method, token, body, headers = {}) => {
  const mod = await import(`../app/api/${route}/route.js`);
  const req = new Request("http://x", {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  const res = await mod[method](req);
  return { status: res.status, body: await res.json() };
};
async function student(email, name) {
  const user = await aauth.createUser({ email, emailVerified: true });
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, `s${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const token = await (await signInWithCustomToken(auth, await aauth.createCustomToken(user.uid))).user.getIdToken();
  const r = await call("join", "POST", token, { agree: true, name }, { "x-forwarded-for": "10.3." + user.uid.slice(0, 6) });
  assert.equal(r.status, 200, `join ${email}: ${JSON.stringify(r.body)}`);
  return { uid: user.uid, token, email };
}
const pick = (s, first, last, extra = {}) => call("crush", "POST", s.token, { action: "add", first, last, ...extra });
const alertsFor = async (s) => (await call("crush", "POST", s.token, { action: "alerts" })).body.count;
const matchesAll = async () => (await db.collection("matches").get()).size;

before(async () => {
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });
  db = adminDb(); aauth = adminAuth();
  process.env.APP_URL = "https://app.test";
  const mock = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { sent.push(JSON.parse(body)); res.writeHead(200); res.end("{}"); });
  });
  await new Promise((r) => mock.listen(8096, r));
  process.env.RESEND_API_KEY = "test";
  process.env.MAIL_FROM = "Campus Crush <login@example.com>";
  process.env.RESEND_API_URL = "http://127.0.0.1:8096/send";
  setNow(T0);
});

test("a name-only pick never reaches another school, before or after that person joins", async () => {
  const ann = await student("ann@lehigh.edu", "Ann Alpha");
  await pick(ann, "Bo", "Beta");                                          // Ann (Lehigh) picks "Bo Beta" by name; nobody by that name yet
  const bo = await student("bo@stanford.edu", "Bo Beta");                 // a Bo Beta joins, but at Stanford
  assert.equal((await db.collection("picks").where("from", "==", ann.uid).get()).docs[0].data().toUid, null, "not linked to the Stanford Bo");
  assert.equal(await alertsFor(bo), 0);
  // Bo picks "Ann Alpha" by name: Ann is at another school, so it finds nobody
  const r = await pick(bo, "Ann", "Alpha");
  assert.equal(r.body.matched, false);
  assert.equal((await db.collection("picks").where("from", "==", bo.uid).get()).docs[0].data().toUid, null);
  assert.equal(await alertsFor(ann), 0);
  assert.equal(await matchesAll(), 0, "no match across schools");
  // A Lehigh Bo Beta joining later DOES pick up Ann's waiting pick (same school), and it matches the moment she is picked back
  const bo2 = await student("bo2@lehigh.edu", "Bo Beta");
  assert.equal((await db.collection("picks").where("from", "==", ann.uid).get()).docs[0].data().toUid, bo2.uid);
  assert.equal((await pick(bo2, "Ann", "Alpha")).body.matched, true);
  assert.equal(await matchesAll(), 1);
});

test("typing someone's email from another school is refused, and no note ever goes across schools", async () => {
  sent.length = 0;
  const cy = await student("cy@lehigh.edu", "Cy Gamma");
  await student("dee@stanford.edu", "Dee Delta");
  assert.equal((await pick(cy, "Dee", "Delta", { email: "dee@stanford.edu" })).body.error, "other-school");
  assert.equal((await pick(cy, "Dee", "Delta", { email: "dee@stanford.edu", phrase: "interesting" })).body.error, "other-school");
  assert.equal((await pick(cy, "Eve", "Epsilon", { email: "eve@gmail.com" })).body.error, "bad-email");
  assert.equal(sent.filter((m) => /stanford/.test(m.to[0])).length, 0);
  assert.equal((await db.collection("picks").where("from", "==", cy.uid).get()).size, 0, "nothing was saved");
  // The rule used by the notes themselves (not only the route)
  const { sendAnonymousNote } = await import("../app/api/_crush.js");
  assert.equal(await sendAnonymousNote(db, cy.uid, "dee@stanford.edu", "interesting"), "other-school");
  assert.equal(sent.length, 0);
});

test("student subdomains are the same school, for picking, notes and matching", async () => {
  sent.length = 0;
  const fay = await student("fay@student.mit.edu", "Fay Zeta");
  const gus = await student("gus@mit.edu", "Gus Eta");
  const r = await pick(fay, "Gus", "Eta", { email: "gus@alum.mit.edu", phrase: "interesting" });     // a third MIT address for Gus: same school, accepted
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.ok, true);
  assert.equal(sent.filter((m) => m.to[0] === "gus@alum.mit.edu").length, 0, "Gus is a member, so he is told in the app, not by email");
  await pick(fay, "Hank", "Nobody", { email: "hank@alum.mit.edu", phrase: "interesting" });   // not a member: a same-school subdomain address gets the email
  assert.equal(sent.filter((m) => m.to[0] === "hank@alum.mit.edu").length, 1);
  assert.ok((await db.collection("picks").where("from", "==", fay.uid).get()).docs.map((d) => d.data().toUid).includes(gus.uid), "found by name inside the school");
  assert.equal((await pick(gus, "Fay", "Zeta")).body.matched, true);
  assert.equal(((await db.collection("users").doc(fay.uid).get()).data()).school, "mit.edu");
});

test("two schools can share a name and nothing crosses: directory keys, fingerprints and matches stay apart", async () => {
  const [a, b] = [await student("jo@harvard.edu", "Jo Same"), await student("jo@yale.edu", "Jo Same")];
  const dir = async (u) => (await db.collection("directory").doc(u.uid).get()).data().nameKey;
  assert.equal(await dir(a), "harvard.edu|jo same");
  assert.equal(await dir(b), "yale.edu|jo same");
  const x = await student("xi@harvard.edu", "Xi Picker");
  const y = await student("yu@yale.edu", "Yu Picker");
  await pick(x, "Jo", "Same"); await pick(y, "Jo", "Same");
  const to = async (u) => (await db.collection("picks").where("from", "==", u.uid).get()).docs[0].data().toUid;
  assert.equal(await to(x), a.uid);
  assert.equal(await to(y), b.uid);
  // Each Jo picks back: each pair matches inside its own school, never with the other
  assert.equal((await pick(a, "Xi", "Picker")).body.matched, true);
  assert.equal((await pick(b, "Yu", "Picker")).body.matched, true);
  const pairs = (await db.collection("matches").get()).docs.map((d) => d.data().members.map((u) => ({ [a.uid]: "a", [b.uid]: "b", [x.uid]: "x", [y.uid]: "y" }[u])).sort().join(""));
  assert.ok(pairs.includes("ax") && pairs.includes("by") && !pairs.includes("ay") && !pairs.includes("bx"));
});

test("the match itself refuses to join two different schools, even if a pick pointed across", async () => {
  const p = await student("pat@lehigh.edu", "Pat Theta");
  const q = await student("quin@stanford.edu", "Quin Iota");
  // Force a bad state directly in the database: each has the other picked by account
  await db.collection("picks").doc(`${p.uid}_x`).set({ from: p.uid, toUid: q.uid, toNameHash: "h1", toEmailHash: null, active: true, createdAt: Date.now() });
  await db.collection("picks").doc(`${q.uid}_x`).set({ from: q.uid, toUid: p.uid, toNameHash: "h2", toEmailHash: null, active: true, createdAt: Date.now() });
  const { tryMatch } = await import("../app/api/_crush.js");
  const before = await matchesAll();
  await tryMatch(db, p.uid);
  assert.equal(await matchesAll(), before, "no cross-school match is created");
});
