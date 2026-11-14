import crypto from "node:crypto";
import nodemailer from "nodemailer";
import webpush from "web-push";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { BRAND } from "../brand.js";
import { isCollegeEmail } from "../schools.js";

// Any college email (.edu). Which school it belongs to is decided in app/schools.js.
export { isCollegeEmail };
export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

// Current time. In tests the clock can be moved with TEST_CLOCK_OFFSET (ignored in production).
export const nowMs = () =>
  Date.now() + (process.env.NODE_ENV === "production" ? 0 : Number(process.env.TEST_CLOCK_OFFSET || 0));

// Server-side Firebase. On Vercel this uses the service account JSON in FIREBASE_SERVICE_ACCOUNT.
// Locally (emulators) it only needs the project id.
export function getAdmin() {
  let app = getApps()[0];
  if (!app) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (raw) {
      app = initializeApp({ credential: cert(JSON.parse(raw)) });
    } else if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST) {
      app = initializeApp({ projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "demo-lum" });
    } else {
      throw new Error("not-configured");
    }
  }
  return { db: getFirestore(app), auth: getAuth(app) };
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// ---------- Names of people you picked ----------
// So your list reads the same on every device, the name you typed is kept encrypted (AES-256-GCM, with a key made from a
// server secret and your account) and is only ever returned to you.
const labelKey = (uid) => crypto.createHash("sha256").update(`${process.env.CODE_PEPPER || process.env.FIREBASE_SERVICE_ACCOUNT || "dev-pepper"}|label|${uid}`).digest();
export function sealLabel(uid, text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", labelKey(uid), iv);
  const enc = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}
export function openLabel(uid, sealed) {
  try {
    const [iv, tag, enc] = String(sealed).split(".").map((s) => Buffer.from(s, "base64url"));
    const d = crypto.createDecipheriv("aes-256-gcm", labelKey(uid), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch { return null; }
}

// ---------- Staying signed in ----------
// After a correct code the server also sets a signed cookie that lasts 90 days. If a browser forgets the sign-in kept
// on the page (phones do this), the page quietly swaps the cookie for a fresh sign-in, so people aren't asked again.
const SESSION_DAYS = 90;
const sessionSig = (body) => crypto.createHmac("sha256", `${process.env.CODE_PEPPER || process.env.FIREBASE_SERVICE_ACCOUNT || "dev-pepper"}|session`).update(body).digest("base64url");
export function sessionCookie(uid) {
  const body = `${uid}.${Date.now() + SESSION_DAYS * 86400000}`;
  return `cc_session=${body}.${sessionSig(body)}; Max-Age=${SESSION_DAYS * 86400}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
export const clearedSessionCookie = "cc_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax";
export function readSession(req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)cc_session=([^;]+)/);
  if (!m) return null;
  const parts = m[1].split(".");
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  const want = sessionSig(`${uid}.${exp}`);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  if (!(Number(exp) > Date.now())) return null;
  return uid;
}

// ---------- Hashing: we store scrambled values, never the originals ----------
const pepper = () => process.env.CODE_PEPPER || process.env.FIREBASE_SERVICE_ACCOUNT || "dev-pepper";
export const emailId = (email) => crypto.createHash("sha256").update(email).digest("hex");
export const hashCode = (email, code) => crypto.createHash("sha256").update(`${email}:${code}:${pepper()}`).digest("hex");
export const scramble = (label, value) =>
  crypto.createHmac("sha256", pepper()).update(`${label}:${String(value).trim().toLowerCase()}`).digest("hex");
export const emailHmac = (email) => scramble("email", email);
export const nameHmac = (nameKey) => scramble("name", nameKey);

// ---------- Who is asking ----------
// Verifies the caller's Firebase ID token. Returns { uid, email, fb } or throws a Response.
export async function requireStudent(req) {
  const header = req.headers.get("authorization") || "";
  const idToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!idToken) throw json({ error: "signed-out" }, 401);
  let fb;
  try { fb = getAdmin(); } catch { throw json({ error: "not-configured" }, 503); }
  try {
    const t = await fb.auth.verifyIdToken(idToken);
    if (!t.email_verified || !isCollegeEmail(t.email || "")) throw new Error("not-college");
    return { uid: t.uid, email: t.email.toLowerCase(), fb };
  } catch {
    throw json({ error: "signed-out" }, 401);
  }
}

// Counts an action against a per-key limit. Returns false once the limit is used up.
export async function allow(db, key, { max, windowMs }) {
  const ref = db.collection("limits").doc(key);
  const now = nowMs();
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.exists ? s.data() : null;
    const fresh = !d || now - d.start > windowMs;
    const count = fresh ? 0 : d.count;
    if (count >= max) return false;
    tx.set(ref, { start: fresh ? now : d.start, count: count + 1 });
    return true;
  });
}

// Anonymous counters for the organizer stats page: how many times each step happened, per day. Never anything personal.
export async function bump(db, key) {
  try {
    const day = new Date(nowMs()).toISOString().slice(0, 10);
    await db.collection("meta").doc("funnel").set(
      { days: { [day]: { [key]: FieldValue.increment(1) } }, totals: { [key]: FieldValue.increment(1) } },
      { merge: true }
    );
  } catch {}
}

export const ipOf = (req) => (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();

// ---------- Links and unsubscribe ----------
export const appUrl = () => (process.env.APP_URL || "https://getcampuscrush.com").replace(/\/$/, "");
const b64 = (s) => Buffer.from(s).toString("base64url");
export const fromB64 = (s) => Buffer.from(s, "base64url").toString();
export const unsubSig = (email) => scramble("unsub", email).slice(0, 32);
export const unsubUrl = (email) => `${appUrl()}/unsubscribe?e=${b64(email)}&s=${unsubSig(email)}`;

// ---------- Sending email ----------
// Google shows app passwords with spaces, and pasting can add a stray line break. Strip all whitespace.
const smtpCreds = () => ({ user: (process.env.SMTP_USER || "").trim(), pass: (process.env.SMTP_PASS || "").replace(/\s+/g, "") });
// Free option: a dedicated Gmail account (SMTP_USER + SMTP_PASS = an app password).
// Better long-term: your own domain with Resend (RESEND_API_KEY + MAIL_FROM).
async function sendViaResend({ to, subject, html, text, headers }) {
  const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, html, text, headers }),
  });
  if (!res.ok) throw new Error(`mail-failed:${res.status}`);
}

async function sendViaGmail({ to, subject, html, text, headers }) {
  const { user, pass } = smtpCreds();
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com", port: 465, secure: true,
    auth: { user, pass },
  });
  await transport.sendMail({ from: `"${BRAND}" <${user}>`, to, subject, html, text, headers });
}

// Your own domain (Resend) is used whenever it is set up. If it ever fails, the Gmail account is the backup.
export async function sendMail(message) {
  const { user, pass } = smtpCreds();
  const gmail = !!(user && pass);
  if (process.env.RESEND_API_KEY && process.env.MAIL_FROM) {
    try { return await sendViaResend(message); }
    catch (e) { if (!gmail) throw e; }
  }
  if (!gmail) throw new Error("not-configured");
  return sendViaGmail(message);
}

export const mailConfigured = () => {
  const { user, pass } = smtpCreds();
  return !!((user && pass) || (process.env.RESEND_API_KEY && process.env.MAIL_FROM));
};

// ---------- The emails ----------
function frame({ preheader, label, title, body, extra = "", footer }) {
  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f5f1ef;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1ef;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;">
        <tr><td align="center" style="padding-bottom:20px;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;letter-spacing:3px;color:#1c1917;">
          ${BRAND.toUpperCase()}
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e7e0dd;border-radius:16px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#1c1917;">
          <p style="margin:0 0 6px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#be123c;font-weight:700;">${label}</p>
          <p style="margin:0 0 20px;font-size:20px;line-height:28px;font-weight:700;color:#1c1917;">${title}</p>
          <p style="margin:0;font-size:16px;line-height:24px;color:#44403c;">${body}</p>
          ${extra}
        </td></tr>
        <tr><td align="center" style="padding-top:20px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#a8a29e;">${footer}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const button = (url, label) =>
  `<p style="margin:24px 0 0;"><a href="${url}" style="display:inline-block;background:#be123c;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:12px 22px;border-radius:10px;">${label}</a></p>`;

export function codeEmail(code) {
  const text = [
    `Your ${BRAND} code is ${code}`,
    "",
    "It expires in 10 minutes.",
    "",
    "If you didn't ask for this, you can ignore this email. Nobody can sign in without the code.",
  ].join("\n");
  // Deliberately plain: no logo, no card, no symbols. The code is plain digits so it can be copied or suggested by the phone.
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#ffffff;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your ${BRAND} code is ${code}. It expires in 10 minutes.</div>
  <div style="max-width:420px;margin:0 auto;padding:28px 20px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#1c1917;">
    <p style="margin:0 0 12px;font-size:16px;line-height:24px;">Your ${BRAND} code is</p>
    <p style="margin:0 0 16px;font-family:'Courier New',monospace;font-size:34px;line-height:40px;font-weight:700;letter-spacing:6px;-webkit-user-select:all;user-select:all;">${code}</p>
    <p style="margin:0;font-size:14px;line-height:22px;color:#57534e;">It expires in 10 minutes. If you didn&rsquo;t ask for this, you can ignore this email.</p>
  </div>
</body>
</html>`;
  return { subject: `${code} is your ${BRAND} code`, html, text };
}

// The anonymous note. It never names or hints at who sent it.
const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function noteEmail(unsub, hint = "") {
  const site = appUrl();
  const text = [
    `Someone on ${BRAND} connected with you.`,
    "",
    ...(hint ? ["They left you a hint:", `"${hint}"`, ""] : []),
    "We can't tell you who, and nobody ever will unless you both pick each other.",
    `${BRAND} is a private app for college students. Nothing is shared unless you both pick each other.`,
    "",
    "Once you join, you can ask for a hint about who it was.",
    `Curious? ${site}`,
    "",
    `Don't want emails like this? Unsubscribe: ${unsub}`,
  ].join("\n");
  const hintBlock = hint
    ? `<p style="margin:20px 0 0;background:#f5f1ef;border-radius:12px;padding:16px 18px;font-size:16px;line-height:24px;color:#1c1917;"><span style="display:block;margin-bottom:4px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#78716c;font-weight:700;">Their hint</span>&ldquo;${escapeHtml(hint)}&rdquo;</p>`
    : "";
  const html = frame({
    preheader: hint ? "They left you a hint. They'll stay anonymous." : "A student at your school wanted you to know. They'll stay anonymous.",
    label: "A quiet hello",
    title: `Someone on ${BRAND} connected with you`,
    body: `We can&rsquo;t tell you who, and nobody ever will unless you both pick each other. ${BRAND} is a private app for college students. Once you join, you can ask for a hint about who it was.`,
    extra: `${hintBlock}<p style="margin:20px 0 0;font-size:16px;line-height:24px;"><a href="${site}" style="color:#be123c;font-weight:700;">Join ${BRAND}</a></p>`,
    footer: `<a href="${unsub}" style="color:#a8a29e;">Unsubscribe</a> from emails like this. Something not right? Write to campuscrushhhh@gmail.com.`,
  });
  return { subject: `Someone on ${BRAND} connected with you`, html, text };
}

export function eventChosenEmail(unsub) {
  const text = [
    "You were chosen.",
    "",
    `You entered to win a date with Dev R. Gupta on ${BRAND}, and you were chosen. We'll reach out to you shortly.`,
    "",
    `Questions? campuscrushhhh@gmail.com`,
    `Unsubscribe from these emails: ${unsub}`,
  ].join("\n");
  const html = frame({
    preheader: "You were chosen. We'll reach out shortly.",
    label: "Event",
    title: "You were chosen",
    body: `You entered to win a date with Dev R. Gupta on ${BRAND}, and you were chosen. We&rsquo;ll reach out to you shortly.`,
    footer: `<a href="${unsub}" style="color:#a8a29e;">Unsubscribe</a> from emails like this. Questions? campuscrushhhh@gmail.com`,
  });
  return { subject: "You were chosen", html, text };
}

export function matchEmail(unsub) {
  const text = [
    "You have a match.",
    "",
    `Open ${BRAND} to see who: ${appUrl()}/match`,
    "",
    `Unsubscribe from these emails: ${unsub}`,
  ].join("\n");
  const html = frame({
    preheader: "Open the app to see who.",
    label: "New match",
    title: "You have a match",
    body: "You and someone else picked each other. Open the app to see who. It&rsquo;s open for 48 hours.",
    extra: button(`${appUrl()}/match`, "See my match"),
    footer: `<a href="${unsub}" style="color:#a8a29e;">Unsubscribe</a> from match emails.`,
  });
  return { subject: "You have a match", html, text };
}

// Tells a member there is hint news, without saying anything about who or what. kind: "ask" (someone wants a hint from you) or "hint" (you got one).
export function hintNewsEmail(unsub, kind) {
  const ask = kind === "ask";
  const title = ask ? "Someone wants a hint" : "You got a hint";
  const body = ask
    ? "Someone you picked is curious about who you are. Open the app to send them a hint. They&rsquo;ll never see your name."
    : "Someone sent you a hint about who picked you. Open the app to read it. They&rsquo;ll stay anonymous.";
  const text = [title + ".", "", body.replace(/&rsquo;/g, "'"), "", `Open ${BRAND}: ${appUrl()}/pick`, "", `Unsubscribe from these emails: ${unsub}`].join("\n");
  const html = frame({
    preheader: ask ? "Open the app to send a hint." : "Open the app to read it.",
    label: "Hint",
    title,
    body,
    extra: button(`${appUrl()}/pick`, "Open the app"),
    footer: `<a href="${unsub}" style="color:#a8a29e;">Unsubscribe</a> from emails like this.`,
  });
  return { subject: title, html, text };
}

// The occasional organizer-triggered nudges. Plain and short on purpose (no images, one button, a real text version, an
// unsubscribe link) so they read like a message from a person and are less likely to be filed as spam. None of them says who.
// kind: "nopicks" (a member with nobody picked), "hint" (a member whose picks have no hint), "picked" (a member someone picked) or "outside" (someone who was sent a note but hasn't joined).
export function nudgeEmail(kind, unsub, first = "") {
  const hi = first ? `Hi ${escapeHtml(first)}, ` : "";
  const T = {
    nopicks: {
      subject: "Got someone on your mind yet?",
      label: "A small nudge",
      title: "Got someone on your mind yet?",
      body: `${hi}no pressure, but if there's someone at your school you've been curious about, you can pick them in a few seconds. Even if you're shy about it, nobody ever sees who you picked. They only find out if they picked you too, and then you match.`,
      cta: "Pick someone", path: "/pick", pre: "Picks are private. It takes a few seconds.",
    },
    hint: {
      subject: "Want to give them a hint?",
      label: "A small nudge",
      title: "Want to give them a hint?",
      body: `${hi}you picked someone on ${BRAND}. A short hint, like a class you share, can make them more likely to pick you back. They'll never see your name.`,
      cta: "Add a hint", path: "/pick", pre: "A short hint can help. They never learn who you are.",
    },
    picked: {
      subject: "Someone thought you were interesting",
      label: "Good news",
      title: "Someone thought you were interesting",
      body: `${hi}someone on ${BRAND} picked you. We can't tell you who. You can ask them for a hint, or pick the people you're curious about. If they picked you too, you match.`,
      cta: "Open the app", path: "/pick", pre: "We can't tell you who, but you can ask for a hint.",
    },
    outside: {
      subject: "Still curious who it was?",
      label: "A quiet follow-up",
      title: "Still curious who it was?",
      body: `A few days ago someone on ${BRAND} connected with you. They're still anonymous. Join to ask them for a hint, and pick someone back if you'd like. This is the last email we'll send about it.`,
      cta: `Join ${BRAND}`, path: "", pre: "This is the last email about it.",
    },
  }[kind];
  const url = `${appUrl()}${T.path}`;
  const plain = T.body.replace(/&rsquo;/g, "'").replace(/&amp;/g, "&");
  const text = [T.title, "", plain, "", `${T.cta}: ${url}`, "", `Don't want emails like this? Unsubscribe: ${unsub}`].join("\n");
  const html = frame({
    preheader: T.pre,
    label: T.label,
    title: T.title,
    body: T.body,
    extra: button(url, T.cta),
    footer: `<a href="${unsub}" style="color:#a8a29e;">Unsubscribe</a> from emails like this. Questions? campuscrushhhh@gmail.com`,
  });
  return { subject: T.subject, html, text };
}

export const unsubHeaders = (unsub) => ({ "List-Unsubscribe": `<${unsub}>` });


// ---------- Web push notifications ----------
// Keys: NEXT_PUBLIC_VAPID_PUBLIC_KEY (public) and VAPID_PRIVATE_KEY (secret).
export const pushConfigured = () => !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) || !!process.env.PUSH_DRY_RUN;

// Sends one notification. Returns "ok", "gone" (the browser unsubscribed; drop it) or "error".
export async function sendPush(subscription, payload) {
  if (process.env.PUSH_DRY_RUN) {
    (globalThis.__pushLog ||= []).push({ endpoint: subscription.endpoint, payload });
    return "ok";
  }
  try {
    webpush.setVapidDetails(appUrl(), process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 6 * 60 * 60 });
    return "ok";
  } catch (e) {
    return e?.statusCode === 404 || e?.statusCode === 410 ? "gone" : "error";
  }
}

// Pushes to every device a student has turned notifications on for. Returns how many were delivered.
export async function pushToUser(db, uid, payload) {
  const ref = db.collection("pushSubs").doc(uid);
  const snap = await ref.get();
  const subs = snap.exists ? snap.data().subs || {} : {};
  let sent = 0;
  for (const [id, sub] of Object.entries(subs)) {
    const r = await sendPush(sub, payload);
    if (r === "ok") sent++;
    else if (r === "gone") await ref.update({ [`subs.${id}`]: FieldValue.delete() });
  }
  return sent;
}
