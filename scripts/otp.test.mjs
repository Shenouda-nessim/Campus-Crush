// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/otp.test.mjs"
import http from "node:http";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, writeBatch } from "firebase/firestore";

const sent = [];
let mock;

before(async () => {
  mock = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { sent.push(JSON.parse(body)); res.writeHead(200); res.end("{}"); });
  });
  await new Promise((r) => mock.listen(8099, r));
  process.env.RESEND_API_KEY = "test";
  process.env.MAIL_FROM = "LUMATCH <login@example.com>";
  process.env.RESEND_API_URL = "http://127.0.0.1:8099/send";
});
after(() => mock.close());

const post = async (route, body) => {
  const mod = await import(`../app/api/${route}/route.js`);
  const res = await mod.POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const lastCode = () => sent.at(-1).text.match(/code is (\d{6})/)[1];

test("rejects non-Lehigh addresses", async () => {
  const r = await post("send-code", { email: "someone@gmail.com" });
  assert.equal(r.status, 400);
  assert.equal(sent.length, 0);
});

test("sends a designed email with a 6-digit code, then signs in once", async () => {
  const r = await post("send-code", { email: "ann@lehigh.edu" });
  assert.equal(r.status, 200);
  const mail = sent.at(-1);
  assert.deepEqual(mail.to, ["ann@lehigh.edu"]);
  assert.match(mail.subject, /^\d{6} is your LUMATCH code$/);
  assert.match(mail.html, /LUMATCH/);
  assert.ok(mail.text.includes("expires in 10 minutes"));
  const code = lastCode();

  assert.equal((await post("send-code", { email: "ann@lehigh.edu" })).status, 429); // too soon
  assert.equal((await post("verify-code", { email: "ann@lehigh.edu", code: code === "000000" ? "111111" : "000000" })).body.error, "wrong");

  const ok = await post("verify-code", { email: "ann@lehigh.edu", code });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal((await post("verify-code", { email: "ann@lehigh.edu", code })).body.error, "expired"); // single use

  // The token must work with the real Firestore rules (email + verified claims).
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, "t1");
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithCustomToken(auth, ok.body.token);
  const claims = (await cred.user.getIdTokenResult()).claims;
  assert.equal(claims.email, "ann@lehigh.edu");
  assert.equal(claims.email_verified, true);

  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const b = writeBatch(db);
  const uid = cred.user.uid;
  b.set(doc(db, "users", uid), { name: "Ann Lee", phone: "6105550100", email: "ann@lehigh.edu", classYear: "Junior", createdAt: serverTimestamp() });
  b.set(doc(db, "directory", uid), { name: "Ann Lee", classYear: "Junior" });
  b.set(doc(db, "meta", "stats"), { signups: 1 });
  await b.commit(); // would throw if rules rejected it
});

test("locks after too many wrong guesses", async () => {
  const email = "bob@lehigh.edu";
  assert.equal((await post("send-code", { email })).status, 200);
  const code = lastCode();
  const wrong = code === "123456" ? "654321" : "123456";
  for (let i = 0; i < 5; i++) assert.equal((await post("verify-code", { email, code: wrong })).body.error, "wrong");
  assert.equal((await post("verify-code", { email, code })).body.error, "locked");
});
