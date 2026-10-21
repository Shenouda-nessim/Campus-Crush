// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/server.test.mjs"
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { initializeApp as initAdmin, getApps } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { getFirestore as adminDb } from "firebase-admin/firestore";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";

let db, aauth, n = 0;
const tokens = {};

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

// Creates a verified Lehigh student (auth user + profile + directory) and returns their ID token.
async function student(handle, name, classYear = "Junior") {
  const user = await aauth.createUser({ email: `${handle}@lehigh.edu`, emailVerified: true });
  await db.collection("users").doc(user.uid).set({ name, email: `${handle}@lehigh.edu`, classYear, createdAt: new Date() });
  await db.collection("directory").doc(user.uid).set({ name, classYear });
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, `c${n++}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithCustomToken(auth, await aauth.createCustomToken(user.uid));
  tokens[handle] = await cred.user.getIdToken();
  return { uid: user.uid, token: tokens[handle] };
}

before(async () => {
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });
  db = adminDb();
  aauth = adminAuth();
  process.env.CRON_SECRET = "secret";
  await db.collection("meta").doc("week").set({ id: "w1", opensAt: Date.now() - 60_000, revealAt: Date.now() + 3_600_000, locksAt: Date.now() + 1_800_000 });
});

test("search needs a signed-in Lehigh student", async () => {
  assert.equal((await call("search", "POST", null, { name: "Bob Ray" })).status, 401);
  assert.equal((await call("search", "POST", "garbage", { name: "Bob Ray" })).status, 401);
});

test("exact full-name search finds people, never lists, never matches partial names", async () => {
  const ann = await student("ann1", "Ann Lee");
  const bob = await student("bob1", "Bob Ray", "Senior");
  await call("claim", "POST", ann.token, {});
  await call("claim", "POST", bob.token, {});

  const hit = await call("search", "POST", ann.token, { name: "  bob   RAY " });
  assert.equal(hit.status, 200);
  assert.equal(hit.body.results.length, 1);
  assert.equal(hit.body.results[0].uid, bob.uid);
  assert.equal(hit.body.results[0].classYear, "Senior");
  assert.equal(hit.body.results[0].handle, "bob1");

  assert.deepEqual((await call("search", "POST", ann.token, { name: "Bob" })).body.results, []);     // partial: nothing
  assert.deepEqual((await call("search", "POST", ann.token, { name: "Ann Lee" })).body.results, []); // yourself: hidden
  assert.deepEqual((await call("search", "POST", ann.token, { name: "Nobody Here" })).body.results, []);
});

test("search: blocked pairs can't find each other", async () => {
  const cy = await student("cy1", "Cy Dunn");
  const di = await student("di1", "Di Moon");
  await call("claim", "POST", cy.token, {}); await call("claim", "POST", di.token, {});
  await db.collection("blocks").doc(`${di.uid}_${cy.uid}`).set({ blocker: di.uid, blocked: cy.uid, createdAt: new Date() });
  assert.deepEqual((await call("search", "POST", cy.token, { name: "Di Moon" })).body.results, []);
  assert.deepEqual((await call("search", "POST", di.token, { name: "Cy Dunn" })).body.results, []);
});

test("search is rate limited: 5 misses in a row cool down, and there is a daily cap", async () => {
  const eve = await student("eve1", "Eve Fox");
  await call("claim", "POST", eve.token, {});
  for (let i = 0; i < 5; i++) assert.equal((await call("search", "POST", eve.token, { name: `Nobody Number${"x".repeat(i)}` })).status, 200);
  assert.equal((await call("search", "POST", eve.token, { name: "Another Miss" })).body.error, "cooldown");

  const fay = await student("fay1", "Fay Gray");
  await call("claim", "POST", fay.token, {});
  const hit = await student("hit1", "Hit Target");
  await call("claim", "POST", hit.token, {});
  for (let i = 0; i < 10; i++) assert.equal((await call("search", "POST", fay.token, { name: "Hit Target" })).status, 200);
  assert.equal((await call("search", "POST", fay.token, { name: "Hit Target" })).body.error, "daily-limit");
});

test("waiting pick: nothing is sent, it activates silently when the person joins", async () => {
  const gus = await student("gus1", "Gus Hall");
  await call("claim", "POST", gus.token, {});

  const bad = await call("waiting", "POST", gus.token, { email: "someone@gmail.com" });
  assert.equal(bad.status, 400);
  assert.equal((await call("waiting", "POST", gus.token, { email: "gus1@lehigh.edu" })).status, 400); // yourself

  const saved = await call("waiting", "POST", gus.token, { email: "newbie1@lehigh.edu" });
  assert.deepEqual(saved.body, { ok: true });
  assert.equal((await db.collection("picks").doc(`w1_${gus.uid}`).get()).exists, false);
  assert.equal((await call("waiting", "POST", gus.token, { email: "other@lehigh.edu" })).body.error, "too-soon");

  // The saved person joins and "claims" their profile.
  const newbie = await student("newbie1", "New Bie");
  await call("claim", "POST", newbie.token, {});
  const pick = (await db.collection("picks").doc(`w1_${gus.uid}`).get()).data();
  assert.equal(pick.to, newbie.uid);
  assert.equal(pick.viaWaiting, true);
});

test("waiting pick on someone already here becomes a pick right away, with the same reply", async () => {
  const hal = await student("hal1", "Hal Ivy");
  const ira = await student("ira1", "Ira Joy");
  await call("claim", "POST", hal.token, {}); await call("claim", "POST", ira.token, {});
  const r = await call("waiting", "POST", hal.token, { email: "ira1@lehigh.edu" });
  assert.deepEqual(r.body, { ok: true });
  assert.equal((await db.collection("picks").doc(`w1_${hal.uid}`).get()).data().to, ira.uid);
});

test("waiting pick does not override a pick you already made", async () => {
  const kim = await student("kim1", "Kim Lane");
  const lou = await student("lou1", "Lou Park");
  const max = await student("max1", "Max Nye");
  for (const s of [kim, lou, max]) await call("claim", "POST", s.token, {});
  await db.collection("picks").doc(`w1_${kim.uid}`).set({ week: "w1", from: kim.uid, to: lou.uid });
  await call("waiting", "POST", kim.token, { email: "max1@lehigh.edu" });
  assert.equal((await db.collection("picks").doc(`w1_${kim.uid}`).get()).data().to, lou.uid);
});

test("delete account removes the student and everything tied to them", async () => {
  const ned = await student("ned1", "Ned Oak");
  const ola = await student("ola1", "Ola Pine");
  await call("claim", "POST", ned.token, {}); await call("claim", "POST", ola.token, {});
  await db.collection("picks").doc(`w1_${ned.uid}`).set({ week: "w1", from: ned.uid, to: ola.uid });
  await db.collection("standing").doc(ned.uid).set({ to: ola.uid });
  const r = await call("delete-account", "POST", ned.token, {});
  assert.equal(r.status, 200);
  for (const [c, id] of [["users", ned.uid], ["directory", ned.uid], ["picks", `w1_${ned.uid}`], ["standing", ned.uid]]) {
    assert.equal((await db.collection(c).doc(id).get()).exists, false, `${c} should be gone`);
  }
  await assert.rejects(aauth.getUser(ned.uid));
});

test("cleanup (cron) needs the secret and clears old data only", async () => {
  assert.equal((await call("cleanup", "GET", null, null)).status, 403);
  await db.collection("picks").doc("old_x").set({ week: "w0", from: "x", to: "y" });
  await db.collection("picks").doc("w1_keep").set({ week: "w1", from: "keep", to: "y" });
  await db.collection("waiting").doc("stale").set({ targetHash: "h", expiresAt: Date.now() - 1000 });
  const r = await call("cleanup", "GET", null, null, { authorization: "Bearer secret" });
  assert.equal(r.status, 200);
  assert.equal((await db.collection("picks").doc("old_x").get()).exists, false);
  assert.equal((await db.collection("picks").doc("w1_keep").get()).exists, true);
  assert.equal((await db.collection("waiting").doc("stale").get()).exists, false);
});
