import { isCollegeEmail, allow, clearedSessionCookie, emailId, getAdmin, ipOf, json, readSession } from "../_server.js";

export const runtime = "nodejs";

// Turns the long-lasting sign-in cookie into a fresh sign-in when a browser has forgotten it, or clears it on sign out.
export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch {}

  if (body.action === "logout") {
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json", "set-cookie": clearedSessionCookie } });
  }

  let fb;
  try { fb = getAdmin(); } catch { return json({ error: "not-configured" }, 503); }
  if (!(await allow(fb.db, `session_${emailId(ipOf(req))}`, { max: 60, windowMs: 60 * 60 * 1000 }))) return json({ error: "too-many" }, 429);

  const uid = readSession(req);
  const none = () => new Response(JSON.stringify({ error: "no-session" }), { status: 401, headers: { "content-type": "application/json", "set-cookie": clearedSessionCookie } });
  if (!uid) return none();
  try {
    const user = await fb.auth.getUser(uid); // deleted accounts can't come back
    if (!user.emailVerified || !isCollegeEmail(user.email || "")) return none();
  } catch { return none(); }
  return json({ token: await fb.auth.createCustomToken(uid) });
}
