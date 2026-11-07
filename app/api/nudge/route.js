import { json, requireStudent } from "../_server.js";
import { nudgePreview, sendBatch } from "../_nudge.js";

export const runtime = "nodejs";
export const maxDuration = 60;   // a batch pauses a few seconds between emails on purpose

// Organizers only (same account IDs as the stats page). "preview" only counts; "send" emails the next small batch of one campaign.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const admins = (process.env.EVENT_ADMIN_UIDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admins.includes(me.uid)) return json({ error: "not-admin", uid: me.uid }, 403);
  const { db } = me.fb;
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad-request" }, 400); }

  if (body?.action === "send") {
    const r = await sendBatch(db, String(body.campaign || ""), body.count);
    if (r.error) return json({ error: r.error }, 400);
    return json(r);
  }
  return json(await nudgePreview(db));
}
