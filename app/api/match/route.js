import { json, nowMs, requireStudent } from "../_server.js";
import { activeMatch, blockUser, cleanContact, listBlocks, swapState, unblock, unmatch } from "../_crush.js";

export const runtime = "nodejs";

// Your current match: who, how long is left, sharing contact details, and block/report.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  let body = {};
  try { body = await req.json(); } catch {}

  if (body.action === "blocks") return json({ blocks: await listBlocks(db, me.uid) });
  if (body.action === "unblock") {
    await unblock(db, me.uid, body.id);
    return json({ ok: true });
  }

  const match = await activeMatch(db, me.uid, nowMs());
  if (!match) return json({ match: null });

  if (body.action === "unmatch") {
    await unmatch(db, match);
    return json({ ok: true, match: null });
  }
  if (body.action === "block") {
    await blockUser(db, me.uid, match.other, match.data.names[match.other] || "");
    return json({ ok: true, match: null });
  }
  if (body.action === "report") {
    const reason = String(body.reason || "").trim().slice(0, 500);
    if (!reason) return json({ error: "reason-needed" }, 400);
    await db.collection("reports").add({ reporter: me.uid, target: match.other, reason, createdAt: nowMs() });
    return json({ ok: true });
  }

  let contact = null;
  if (body.action === "swap") {
    contact = cleanContact(body.contact);
    if (!contact) return json({ error: "bad-contact" }, 400);
  }
  const swap = await swapState(db, match, me.uid, { contact });
  return json({
    match: { partnerName: match.data.names[match.other] || "Your match", expiresAt: match.data.expiresAt, createdAt: match.data.createdAt },
    swap,
  });
}
