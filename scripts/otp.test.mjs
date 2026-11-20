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

test("rejects addresses that are not college (.edu) emails", async () => {
  for (const email of ["someone@gmail.com", "x@school.edu.evil.com", "x@edu", "x@school.edux"]) {
    const r = await post("send-code", { email });
    assert.equal(r.status, 400, email);
    assert.equal(r.body.error, "not-college", email);
  }
  assert.equal(sent.length, 0);
});

test("any college email can sign in, not only Lehigh: a non-Lehigh .edu and a student subdomain", async () => {
  for (const email of ["kim@stanford.edu", "lee@student.lehigh.edu"]) {
    const r = await post("send-code", { email });
    assert.equal(r.status, 200, email);
    const ok = await post("verify-code", { email, code: lastCode() });
    assert.equal(ok.status, 200, email);
    assert.ok(ok.body.token);
  }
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

test("a long-lasting sign-in cookie is set, can bring the sign-in back, is signed, and dies with the account or sign out", async () => {
  const sess = await import("../app/api/session/route.js");
  const verify = await import("../app/api/verify-code/route.js");
  const sendCode = await import("../app/api/send-code/route.js");
  const { getAuth: adminAuth } = await import("firebase-admin/auth");
  const { getApps, initializeApp: initAdmin } = await import("firebase-admin/app");
  if (!getApps().length) initAdmin({ projectId: "demo-lum" });

  await sendCode.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ email: "sess@lehigh.edu" }) }));
  const res = await verify.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ email: "sess@lehigh.edu", code: lastCode() }) }));
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /^cc_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Max-Age=7776000/); // 90 days
  const value = cookie.split(";")[0];

  const restore = (cookieValue) => sess.POST(new Request("http://x", { method: "POST", headers: cookieValue ? { cookie: cookieValue } : {}, body: JSON.stringify({ action: "restore" }) }));
  const ok = await restore(value);
  assert.equal(ok.status, 200);
  assert.ok((await ok.json()).token);

  assert.equal((await restore(null)).status, 401);                                   // no cookie
  const bad = value.slice(0, -3) + (value.endsWith("aaa") ? "bbb" : "aaa");
  assert.equal((await restore(bad)).status, 401);                                    // tampered

  const out = await sess.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ action: "logout" }) }));
  assert.match(out.headers.get("set-cookie"), /Max-Age=0/);                          // sign out clears it

  const uid = value.split("=")[1].split(".")[0];
  await adminAuth().deleteUser(uid);
  assert.equal((await restore(value)).status, 401);                                  // a deleted account can't come back
});
