import { FieldValue } from "firebase-admin/firestore";
import { getAdmin, json, nowMs } from "../_server.js";
import { expireMatch, purge } from "../_crush.js";
import { OUTSIDE_KEEP_MS } from "../_nudge.js";
import { EVENT } from "../../event/config.js";

export const runtime = "nodejs";

// Daily housekeeping (Vercel Cron). Keeps stored data to what is still needed:
// matches past their 48 hours (and the crushes behind them), expired login codes, and
// leftovers from earlier versions of the app.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "forbidden" }, 403);
  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  const { db } = fb;
  const now = nowMs();
  const out = {};

  const expired = await db.collection("matches").where("expiresAt", "<=", now).get();
  for (const d of expired.docs) await expireMatch(db, d);
  out.expiredMatches = expired.size;

  if (now > EVENT.closesAt + EVENT.keepDays * 24 * 3600 * 1000) out.eventEntries = await purge(db.collection("eventEntries"));
  // Phone numbers are no longer collected at signup (people share contact details with a match instead), so clear the
  // ones saved by earlier versions.
  out.phonesRemoved = 0;
  const withPhone = await db.collection("users").where("phone", ">", "").limit(400).get();
  for (const d of withPhone.docs) { await d.ref.update({ phone: FieldValue.delete() }); out.phonesRemoved++; }
  out.oldAlerts = await purge(db.collection("alerts").where("at", "<", now - 30 * 24 * 3600 * 1000));
  // Hints are kept 30 days after the last activity. Hidden ones hold nothing but a marker and are left alone.
  out.oldHints = 0;
  const staleHints = await db.collection("hintRequests").where("last", "<", now - 30 * 24 * 3600 * 1000).limit(400).get();
  for (const d of staleHints.docs) if (!d.data().hidden) { await d.ref.delete(); out.oldHints++; }
  // Locked addresses kept for a follow-up nudge go after 30 days; the record of who was nudged goes after 120.
  out.oldOutside = await purge(db.collection("outsideEmails").where("at", "<", now - OUTSIDE_KEEP_MS));
  out.oldNudges = await purge(db.collection("nudges").where("at", "<", now - 120 * 24 * 3600 * 1000));
  out.expiredCodes = await purge(db.collection("authCodes").where("expiresAt", "<", now));
  out.oldSearchLimits = await purge(db.collection("limits").where("start", "<", now - 100 * 24 * 3600 * 1000));
  // Collections from earlier designs of the app.
  out.legacy = 0;
  for (const c of ["swaps", "waiting", "standing"]) out.legacy += await purge(db.collection(c));
  return json(out);
}
