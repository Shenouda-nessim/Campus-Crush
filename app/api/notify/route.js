import { BRAND } from "../../brand.js";
import {
  emailHmac, getAdmin, json, mailConfigured, nowMs, pushConfigured, pushToUser, revealEmail, sendMail, unsubHeaders, unsubUrl,
} from "../_server.js";
import { lastReveal } from "../../schedule.js";

export const runtime = "nodejs";

// Friday reveal reminder (Vercel Cron). Notifies everyone who has a crush set before the reveal,
// once per reveal, by email and by push notification if they turned it on. The message is identical for
// everyone, so it says nothing about the result.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "forbidden" }, 403);
  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  if (!mailConfigured() && !pushConfigured()) return json({ error: "notifications-not-configured" }, 503);
  const { db } = fb;

  const now = nowMs();
  const T = lastReveal(now);
  const marker = db.collection("meta").doc("notify");
  if ((await marker.get()).data()?.t === T) return json({ skipped: "already-sent" });
  await marker.set({ t: T, at: now });

  const crushes = await db.collection("crushes").where("active", "==", true).get();
  let sent = 0, failed = 0, pushed = 0;
  for (const c of crushes.docs) {
    if (c.data().updatedAt > T) continue;
    if (pushConfigured()) {
      pushed += await pushToUser(db, c.id, { title: "Your reveal is ready", body: `Open ${BRAND} to find out if it's mutual.`, url: "/pick" });
    }
    if (!mailConfigured()) continue;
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
  return json({ sent, failed, pushed });
}
