"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card, btn } from "../../lib";
import { EVENT } from "../../event/config";
import { eventAdminChoose, eventAdminList, useAuth } from "../../firebase";

// Organizers only. Not linked anywhere. Anyone else who opens it just sees their own account ID.
export default function EventAdmin() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [entries, setEntries] = useState(null);
  const [denied, setDenied] = useState(false);
  const [contact, setContact] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
  }, [ready, user, router]);

  useEffect(() => {
    if (!user?.hasProfile) return;
    eventAdminList().then((r) => setEntries(r.entries)).catch(() => setDenied(true));
  }, [user]);

  const choose = async (e, chosen) => {
    if (chosen && !window.confirm(`Choose ${e.name}? They will be notified, and you'll see their contact details.`)) return;
    setBusy(e.id);
    try {
      const r = await eventAdminChoose(e.id, chosen);
      setEntries((l) => l.map((x) => (x.id === e.id ? { ...x, chosen } : x)));
      setContact(r.contact);
    } catch {}
    setBusy("");
  };

  if (!ready || !user) return null;
  if (denied) {
    return (
      <Shell size="prose">
        <Header />
        <div className={`${card} text-sm`}>
          <p className="font-semibold">Organizers only.</p>
          <p className="mt-2 text-stone-600">If you run this event, your account ID is:</p>
          <p className="mt-1 break-all rounded-lg bg-rose-50 p-2 font-mono text-xs">{user.uid}</p>
        </div>
      </Shell>
    );
  }
  if (!entries) return null;

  return (
    <Shell size="prose">
      <Header />
      <div className="space-y-4">
        <div className={card}>
          <h1 className="text-xl font-bold">{EVENT.person}: entries</h1>
          <a href="/admin/stats" className="text-xs underline text-stone-500">Overall stats</a>
          <p className="mt-1 text-sm text-stone-600">{entries.length} {entries.length === 1 ? "person has" : "people have"} entered. Entries close {new Date(EVENT.closesAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}.</p>
          {contact && (
            <div className="mt-3 rounded-xl bg-rose-950 p-4 text-sm text-white">
              <p className="font-semibold">Contact for {contact.name}</p>
              <p className="mt-1">Phone: {contact.phone}</p>
              <p>Email: {contact.email}</p>
              <button onClick={() => setContact(null)} className="mt-2 text-xs underline text-white/70">Hide</button>
            </div>
          )}
        </div>
        <ul className={`${card} divide-y divide-rose-100 !p-0`}>
          {entries.length === 0 && <li className="p-5 text-sm text-stone-500">No entries yet.</li>}
          {entries.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="font-semibold text-rose-950">{e.name}</p>
                <p className="text-xs text-stone-500">Entered {new Date(e.enteredAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p>
              </div>
              {e.chosen
                ? <button onClick={() => choose(e, false)} disabled={busy === e.id} className="text-xs font-semibold text-emerald-700 underline">Chosen. Undo</button>
                : <button onClick={() => choose(e, true)} disabled={busy === e.id} className={`${btn} !px-4 !py-1.5 text-sm`}>Choose</button>}
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}
