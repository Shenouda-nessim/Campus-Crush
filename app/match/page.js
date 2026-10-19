"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, DATE_PLANS, card, btn } from "../lib";
import { getMyPick, getName, isMutual, readSwap, sendSwap, useAuth, useWeek } from "../firebase";

const TWO_DAYS = 48 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");

function Countdown({ start }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, start + TWO_DAYS - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="mt-4 rounded-xl bg-rose-950 px-4 py-3 text-white">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-widest text-white/60">Time left to connect</span>
        <span className="pulse-ring rounded-lg bg-white/10 px-3 py-1 font-mono text-lg font-bold tabular-nums">{pad(h)}:{pad(m)}:{pad(s)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-pink-500 transition-all duration-1000" style={{ width: `${(left / TWO_DAYS) * 100}%` }} />
      </div>
    </div>
  );
}

function Swap({ week, user, partnerUid, first }) {
  const [mine, setMine] = useState(undefined);
  const [theirs, setTheirs] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const load = async () => {
      const m = await readSwap(week, user.uid);
      if (!live) return;
      setMine(m);
      if (m) setTheirs(await readSwap(week, partnerUid));
    };
    load();
    const t = setInterval(load, 4000);
    return () => { live = false; clearInterval(t); };
  }, [week, user.uid, partnerUid]);

  const click = async () => {
    setBusy(true); setError("");
    try {
      await sendSwap(week, user.uid, partnerUid, user.phone);
      setMine({ phone: user.phone });
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setBusy(false);
  };

  return (
    <section className={`${card} text-center`}>
      <h2 className="font-bold">Swap numbers</h2>
      <p className="mb-4 mt-1 text-sm text-stone-500">Numbers are only shared if you both agree.</p>
      {mine === undefined && <p className="animate-pulse text-sm text-stone-400">Loading…</p>}
      {mine === null && <button onClick={click} disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : `Swap numbers with ${first}`}</button>}
      {mine && !theirs && <p className="animate-pulse text-rose-600">Waiting for {first} to agree…</p>}
      {mine && theirs && (
        <div className="pop-in space-y-2">
          <div className="rounded-xl bg-rose-50 p-3 text-sm">You: <b>{user.phone}</b></div>
          <div className="rounded-xl bg-rose-100 p-3 text-sm">{first}: <b>{theirs.phone}</b></div>
          <p className="pt-2 text-xl font-extrabold text-rose-600">Now go meet in real life!</p>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}

function DateIdea({ first }) {
  const [craving, setCraving] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const [copied, setCopied] = useState(false);
  const options = [["food", "Food"], ["fun", "Entertainment"], ["chill", "Chill"], ["outdoors", "Outdoors"]];

  const generate = (key) => {
    setCraving(key); setPlan(null); setCopied(false); setLoading(true);
    setTimeout(() => { setPlan(DATE_PLANS[key]); setLoading(false); }, 1200);
  };
  const copy = async () => {
    const text = `${plan.title}\n${plan.steps.join("\n")}`;
    try { await navigator.clipboard.writeText(text); } catch {}
    setCopied(true);
  };

  return (
    <section className={card}>
      <h2 className="font-bold">Date idea</h2>
      <p className="mb-3 text-xs text-stone-500">Near Lehigh, Bethlehem PA. What are you craving?</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, label]) => (
          <button key={k} onClick={() => generate(k)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${craving === k ? "border-rose-500 bg-rose-500 text-white" : "border-rose-300 bg-white hover:bg-pink-50"}`}>
            {label}
          </button>
        ))}
      </div>
      {loading && <p className="mt-3 animate-pulse text-sm text-rose-600">Planning something for you and {first}…</p>}
      {plan && (
        <div className="pop-in mt-3 rounded-xl bg-rose-50 p-4">
          <div className="font-bold">{plan.title}</div>
          <ul className="mt-2 space-y-1.5 text-sm">{plan.steps.map((s) => <li key={s}>• {s}</li>)}</ul>
          <button onClick={copy} className={`${btn} mt-3 w-full text-sm`}>{copied ? "Copied. Paste it in a text to " + first : "Copy to send " + first}</button>
        </div>
      )}
    </section>
  );
}

export default function Match() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const { week, ready: weekReady } = useWeek();
  const [partner, setPartner] = useState(null); // { uid, name, classYear }

  useEffect(() => { if (ready && !user) router.replace("/"); }, [ready, user, router]);

  // Only people with a mutual pick can be here.
  useEffect(() => {
    if (!user || !week) return;
    let live = true;
    (async () => {
      const p = Date.now() >= week.revealAt ? await getMyPick(week, user.uid) : null;
      if (!p || !(await isMutual(week, user.uid, p.to))) return live && router.replace("/pick");
      const info = await getName(p.to);
      if (live) setPartner({ uid: p.to, name: info?.name || "Your match", classYear: info?.classYear || "" });
    })().catch(() => live && router.replace("/pick"));
    return () => { live = false; };
  }, [user, week, router]);

  useEffect(() => { if (weekReady && !week) router.replace("/pick"); }, [weekReady, week, router]);

  if (!ready || !user || !week || !partner) return null;

  const first = partner.name.split(" ")[0];
  const initials = partner.name.split(" ").map((w) => w[0]).join("");

  return (
    <Shell size="wide">
      <Header />
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
       <div className="space-y-4">
        <div className={card}>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-950 text-lg font-bold text-white">{initials}</div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">It&apos;s a match</div>
              <h1 className="text-xl font-bold">{partner.name}</h1>
              <div className="text-sm text-stone-500">{partner.classYear}</div>
            </div>
          </div>
          <Countdown start={week.revealAt} />
        </div>
        <Swap week={week} user={user} partnerUid={partner.uid} first={first} />
       </div>
       <DateIdea first={first} />
      </div>
    </Shell>
  );
}
