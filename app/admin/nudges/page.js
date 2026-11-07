"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card, btn } from "../../lib";
import { callApi, useAuth } from "../../firebase";

const WHY = {
  "outside-hours": "Emails only go out between 10am and 9pm Eastern. Try again then.",
  "daily-cap": "Today's limit is used up. Try again tomorrow; a slow start keeps the emails out of spam.",
  "not-configured": "Email isn't set up on this server.",
};

// Organizers only. Sends a small batch at a time; nothing goes out until a button is pressed here.
export default function Nudges() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => { if (ready && !user) router.replace("/"); }, [ready, user, router]);
  const load = () => callApi("/api/nudge", { action: "preview" }).then(setData).catch(() => setDenied(true));
  useEffect(() => { if (user?.hasProfile) load(); }, [user]);

  const send = async (c) => {
    if (!window.confirm(`Send the next batch (up to 10) of: ${c.label}?`)) return;
    setBusy(c.id); setNote("");
    try {
      const r = await callApi("/api/nudge", { action: "send", campaign: c.id, count: 10 });
      setNote(`Sent ${r.sent}${r.failed ? `, ${r.failed} failed${r.stopped ? " (stopped early, try again later)" : ""}` : ""}. ${r.left} still waiting.`);
    } catch (e) { setNote(WHY[e.code] || "That didn't go through."); }
    setBusy("");
    load();
  };

  if (!ready || !user) return null;
  if (denied) {
    return (
      <Shell size="prose">
        <Header />
        <div className={`${card} text-sm`}>
          <p className="font-semibold">Organizers only.</p>
          <p className="mt-2 text-stone-600">If you run this app, your account ID is:</p>
          <p className="mt-1 break-all rounded-lg bg-rose-50 p-2 font-mono text-xs">{user.uid}</p>
        </div>
      </Shell>
    );
  }
  if (!data) return null;
  return (
    <Shell size="prose">
      <Header />
      <div className="space-y-4">
        <div className={card}>
          <h1 className="text-xl font-bold">Nudge emails</h1>
          <a href="/admin/stats" className="text-xs underline text-stone-500">Stats</a>
          <p className="mt-2 text-sm text-stone-600">
            Nothing is sent until you press a button. Each press emails at most 10 people, a few seconds apart. Nobody gets more than one nudge a week, nobody gets the same one twice, and anyone who unsubscribed is skipped. Emails say &ldquo;someone&rdquo;, never who.
          </p>
          <p className="mt-2 text-sm text-stone-600">
            Today: {data.sentToday} of {data.cap} sent. {data.window ? "Inside sending hours." : "Outside sending hours (10am to 9pm Eastern), so sending is paused."}
          </p>
        </div>
        {data.campaigns.map((c) => (
          <div key={c.id} className={card}>
            <p className="text-sm font-semibold">{c.label}</p>
            <p className="mt-1 text-sm text-stone-600">{c.eligible} {c.eligible === 1 ? "person" : "people"} would get this.</p>
            <button onClick={() => send(c)} disabled={!!busy || !c.eligible || !data.window || !data.capLeft} className={`${btn} mt-3`}>
              {busy === c.id ? "Sending…" : "Send next batch"}
            </button>
          </div>
        ))}
        {note && <p className="text-sm text-stone-700">{note}</p>}
      </div>
    </Shell>
  );
}
