import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import crypto from "node:crypto";

export const LEHIGH = /^[^\s@]+@lehigh\.edu$/i;
export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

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

export const emailId = (email) => crypto.createHash("sha256").update(email).digest("hex");

// The code is never stored, only a salted hash of it.
export const hashCode = (email, code) =>
  crypto
    .createHash("sha256")
    .update(`${email}:${code}:${process.env.CODE_PEPPER || process.env.FIREBASE_SERVICE_ACCOUNT || "dev-pepper"}`)
    .digest("hex");

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// ---------- The email ----------
export function codeEmail(code) {
  const spaced = code.split("").join(" ");
  const text = [
    `Your LUMATCH code is ${code}`,
    "",
    "Enter it in LUMATCH to confirm you're a Lehigh student. It expires in 10 minutes.",
    "",
    "If you didn't ask for this, you can ignore this email. Nobody can sign in without the code.",
    "",
    "LUMATCH",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f5f1ef;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your LUMATCH code is ${code}. It expires in 10 minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1ef;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;">
        <tr><td align="center" style="padding-bottom:20px;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:700;letter-spacing:4px;color:#1c1917;">
          <span style="color:#be123c;">&hearts;</span>&nbsp;LUMATCH
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e7e0dd;border-radius:16px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#1c1917;">
          <p style="margin:0 0 6px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#be123c;font-weight:700;">Your sign-in code</p>
          <p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#44403c;">Enter this code in LUMATCH to confirm you&rsquo;re a Lehigh student.</p>
          <div style="background:#f5f1ef;border-radius:12px;padding:20px;text-align:center;font-family:'Courier New',monospace;font-size:36px;font-weight:700;letter-spacing:8px;color:#1c1917;">${spaced}</div>
          <p style="margin:20px 0 0;font-size:14px;line-height:22px;color:#78716c;">This code expires in 10 minutes. Select it and copy, then paste it into the app.</p>
        </td></tr>
        <tr><td align="center" style="padding-top:20px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#a8a29e;">
          Didn&rsquo;t ask for this? You can ignore this email. Nobody can sign in without the code.<br>
          Pick someone. If they picked you too, it&rsquo;s a match.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject: `${code} is your LUMATCH code`, html, text };
}

export async function sendMail({ to, subject, html, text }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error("not-configured");
  const res = await fetch(process.env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  if (!res.ok) throw new Error(`mail-failed:${res.status}`);
}
