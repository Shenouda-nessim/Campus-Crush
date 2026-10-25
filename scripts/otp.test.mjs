// Run with: npx firebase-tools emulators:exec --only firestore,auth --project demo-lum "node --test --test-force-exit scripts/otp.test.mjs"
import http from "node:http";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";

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
  process.env.MAIL_FROM = "Campus Crush <login@example.com>";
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
  assert.match(mail.subject, /^[0-9]{6} is your Campus Crush code$/);
  assert.match(mail.html, /Campus Crush/);
  assert.ok(!mail.html.includes("&hearts;") && !/[♥❤]/.test(mail.html + mail.text), "no heart symbols in the code email");
  assert.ok(mail.text.includes("expires in 10 minutes"));
  const code = lastCode();
  assert.ok(mail.html.includes(">" + code + "<"), "the code must appear as plain digits so copy/paste works");

  assert.equal((await post("send-code", { email: "ann@lehigh.edu" })).status, 429); // too soon
  assert.equal((await post("verify-code", { email: "ann@lehigh.edu", code: code === "000000" ? "111111" : "000000" })).body.error, "wrong");

  const ok = await post("verify-code", { email: "ann@lehigh.edu", code });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal((await post("verify-code", { email: "ann@lehigh.edu", code })).body.error, "expired"); // single use

  // The sign-in token must carry the verified Lehigh email, which the rest of the app relies on.
  const app = initializeApp({ apiKey: "x", projectId: "demo-lum" }, "t1");
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithCustomToken(auth, ok.body.token);
  const claims = (await cred.user.getIdTokenResult()).claims;
  assert.equal(claims.email, "ann@lehigh.edu");
  assert.equal(claims.email_verified, true);

});

test("locks after too many wrong guesses", async () => {
  const email = "bob@lehigh.edu";
  assert.equal((await post("send-code", { email })).status, 200);
  const code = lastCode();
  const wrong = code === "123456" ? "654321" : "123456";
  for (let i = 0; i < 5; i++) assert.equal((await post("verify-code", { email, code: wrong })).body.error, "wrong");
  assert.equal((await post("verify-code", { email, code })).body.error, "locked");
});
