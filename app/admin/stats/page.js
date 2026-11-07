"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card } from "../../lib";
import { callApi, useAuth } from "../../firebase";

const COLS = [
  ["codesRequested", "Codes requested"],
  ["codesVerified", "Codes entered"],
  ["joined", "Profiles finished"],
  ["picks", "Picks saved"],
  ["notes", "Notes sent"],
  ["matches", "Matches"],
];

const spread = (o) => Object.entries(o || {}).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${v} × ${k}`).join(", ") || "none";

// Who picked whom, as made-up numbers that are reshuffled every time this page loads. Only between members; names typed for
// people who aren't on the app are unreadable and only counted.
function Network({ net }) {
  return (
    <div className={`${card} overflow-x-auto`}>
      <h2 className="font-bold">Who picked whom (anonymous)</h2>
      <p className="mt-1 text-xs text-stone-500">Numbers change on every refresh, so Person 1 is never the same person twice.</p>
      <p className="mt-3 text-sm text-stone-700">
        {net.pickers} {net.pickers === 1 ? "person has" : "people have"} picks, {net.links} picks between members, {net.mutualPairs} mutual {net.mutualPairs === 1 ? "pair" : "pairs"}, {net.outsidePicks} to people not on the app yet.
      </p>
      <p className="mt-1 text-xs text-stone-500">Picks made: {spread(net.picksMade)}. Picks received: {spread(net.picksReceived)}.</p>
      {net.rows.length > 0 && (
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-xs text-stone-500"><tr><th className="py-1 pr-3">Person</th><th className="py-1 pr-3">Picked</th><th className="py-1 pr-3">Members they picked</th><th className="py-1 pr-3">Also picked them</th></tr></thead>
          <tbody>
            {net.rows.map((r) => (
              <tr key={r.n} className="border-t border-rose-100">
                <td className="py-1 pr-3 font-semibold">{r.n}</td>
                <td className="py-1 pr-3 tabular-nums">{r.total}{r.outside ? ` (${r.outside} not on app)` : ""}</td>
                <td className="py-1 pr-3">{r.members.join(", ") || "-"}</td>
                <td className="py-1 pr-3">{r.mutual.join(", ") || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Organizers only. Counts per day, nothing personal. Visitors and where they came from are in the Vercel Analytics tab.
export default function Stats() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/");
  }, [ready, user, router]);
  useEffect(() => {
    if (!user?.hasProfile) return;
    callApi("/api/stats", {}).then(setData).catch(() => setDenied(true));
  }, [user]);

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

  const days = Object.keys(data.funnel.days || {}).sort().reverse().slice(0, 14);
  const totals = data.funnel.totals || {};
  return (
    <Shell size="app">
      <Header />
      <div className="space-y-4">
        <div className={card}>
          <h1 className="text-xl font-bold">Stats</h1>
          <p className="mt-1 text-sm text-stone-600">{data.signups} accounts in total. Counts started when this page was added, so earlier activity isn&apos;t included, except accounts.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {COLS.map(([k, label]) => (
              <div key={k} className="rounded-xl bg-rose-50 p-3">
                <div className="text-2xl font-bold tabular-nums text-rose-950">{totals[k] || 0}</div>
                <div className="text-xs text-stone-600">{label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className={card}>
          <h2 className="font-bold">Notifications and nudges</h2>
          <div className="mt-3 rounded-xl bg-rose-50 p-3">
            <div className="text-2xl font-bold tabular-nums text-rose-950">{data.notificationsOn} <span className="text-base font-semibold text-stone-500">of {data.signups}</span></div>
            <div className="text-xs text-stone-600">People with push notifications on</div>
          </div>
          <a href="/admin/nudges" className="mt-3 inline-block text-sm font-semibold underline">Send a nudge email</a>
        </div>
        {data.network && <Network net={data.network} />}
        <div className={`${card} overflow-x-auto`}>
          <h2 className="font-bold">By day (US Eastern is not applied: days are UTC)</h2>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs text-stone-500">
              <tr><th className="py-1 pr-3">Day</th>{COLS.map(([k, label]) => <th key={k} className="py-1 pr-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {days.length === 0 && <tr><td colSpan={COLS.length + 1} className="py-3 text-stone-500">No activity recorded yet.</td></tr>}
              {days.map((d) => (
                <tr key={d} className="border-t border-rose-100">
                  <td className="py-1 pr-3 font-mono text-xs">{d}</td>
                  {COLS.map(([k]) => <td key={k} className="py-1 pr-3 tabular-nums">{data.funnel.days[d][k] || 0}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
