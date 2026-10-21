import { json, nowMs, requireStudent } from "../_server.js";
import { activeMatch, eligibleThisReveal } from "../_crush.js";
import { lastReveal, nextReveal } from "../../schedule.js";

export const runtime = "nodejs";

// "Open my result". Matches only exist for pairs who both picked each other before the last Friday reveal.
export async function POST(req) {
  let me;
  try { me = await requireStudent(req); } catch (r) { return r; }
  const { db } = me.fb;
  const now = nowMs();
  const match = await activeMatch(db, me.uid, now);
  const crush = await db.collection("crushes").doc(me.uid).get();
  return json({
    revealAt: lastReveal(now),
    nextRevealAt: nextReveal(now),
    eligible: eligibleThisReveal(crush.exists ? crush.data() : null, now),
    matched: !!match,
  });
}
