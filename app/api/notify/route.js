import { emailHmac, getAdmin, json, mailConfigured, nowMs, revealEmail, sendMail, unsubHeaders, unsubUrl } from "../_server.js";
import { lastReveal } from "../../schedule.js";

export const runtime = "nodejs";

// Friday reveal reminder (Vercel Cron). Emails everyone who has a crush set before the reveal,
// once per reveal. The email is identical for everyone, so it says nothing about the result.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "forbidden" }, 403);
  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  if (!mailConfigured()) return json({ error: "mail-not-configured" }, 503);
  const { db } = fb;

  const now = nowMs();
  const T = lastReveal(now);
  const marker = db.collection("meta").doc("notify");
  if ((await marker.get()).data()?.t === T) return json({ skipped: "already-sent" });
  await marker.set({ t: T, at: now });

  const crushes = await db.collection("crushes").where("active", "==", true).get();
  let sent = 0, failed = 0;
  for (const c of crushes.docs) {
    if (c.data().updatedAt > T) continue;
    const user = await db.collection("users").doc(c.id).get();
    const email = user.data()?.email;
    if (!email) continue;
    if ((await db.collection("suppress").doc(emailHmac(email)).get()).exists) continue;
    try {
      const unsub = unsubUrl(email);
      await sendMail({ to: email, ...revealEmail(unsub), headers: unsubHeaders(unsub) });
      sent++;
    } catch { failed++; }
  }
  return json({ sent, failed });
}
