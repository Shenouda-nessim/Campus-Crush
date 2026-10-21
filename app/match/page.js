"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, DATE_PLANS, card, btn } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import { blockUser, getMyPick, getName, isMutual, readSwap, reportUser, sendSwap, useAuth, useWeek } from "../firebase";

const TWO_DAYS = 48 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");
const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";
const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";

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

// Your number is only asked for here, only shared if both of you agree, and cleared out afterwards.
function Swap({ week, user, partnerUid, first }) {
  const [mine, setMine] = useState(undefined);
  const [theirs, setTheirs] = useState(null);
  const [phone, setPhone] = useState("");
  const [asking, setAsking] = useState(false);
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

  const send = async (e) => {
    e.preventDefault();
    if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid phone number.");
    setBusy(true); setError("");
    try {
      await sendSwap(week, user.uid, partnerUid, phone.trim());
      setMine({ phone: phone.trim() });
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
      {mine === null && !asking && <button onClick={() => setAsking(true)} className={`${btn} w-full`}>Swap numbers with {first}</button>}
      {mine === null && asking && (
        <form onSubmit={send} className="space-y-2 text-left">
          <label className="text-xs text-stone-500">Your phone number (shared with {first} only if they agree too)</label>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(610) 555-0100" autoComplete="tel" className={field} autoFocus />
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : "Send my number"}</button>
        </form>
      )}
      {mine && !theirs && <p className="animate-pulse text-rose-600">Waiting for {first} to agree…</p>}
      {mine && theirs && (
        <div className="pop-in space-y-2">
          <div className="rounded-xl bg-rose-50 p-3 text-sm">You: <b>{mine.phone}</b></div>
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

// Unmatch/block (silent, permanent) and report.
function Safety({ user, partnerUid, first }) {
  const router = useRouter();
  const [mode, setMode] = useState(null); // block | report | done
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const block = async () => {
    setBusy(true); setError("");
    try { await blockUser(user.uid, partnerUid); router.replace("/pick"); }
    catch { setError("Something went wrong. Please try again."); setBusy(false); }
  };
  const report = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return setError("Tell us briefly what happened.");
    setBusy(true); setError("");
    try { await reportUser(user.uid, partnerUid, reason.trim()); setMode("done"); }
    catch { setError("Something went wrong. Please try again."); }
    setBusy(false);
  };

  return (
    <section className="text-center text-xs text-stone-500">
      {mode === null && (
        <div className="flex justify-center gap-4">
          <button onClick={() => setMode("block")} className="underline">Unmatch and block</button>
          <button onClick={() => setMode("report")} className="underline">Report</button>
        </div>
      )}
      {mode === "block" && (
        <div className={`${card} text-sm`}>
          <p className="font-semibold text-rose-950">Unmatch {first}?</p>
          <p className="mt-1 text-stone-600">The match ends. {first} isn&apos;t told, and you won&apos;t see each other again.</p>
          {error && <p className="mt-2 text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => setMode(null)} className={ghost}>Cancel</button>
            <button onClick={block} disabled={busy} className="w-full rounded-xl bg-rose-950 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "…" : "Unmatch and block"}</button>
          </div>
        </div>
      )}
      {mode === "report" && (
        <form onSubmit={report} className={`${card} space-y-2 text-left text-sm`}>
          <p className="font-semibold text-rose-950">Report {first}</p>
          <p className="text-stone-600">For a fake account, harassment, or anything that made you feel unsafe. We read every report.</p>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="What happened?" className={field} />
          {error && <p className="text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode(null)} className={ghost}>Cancel</button>
            <button disabled={busy} className={`${btn} w-full !py-2.5 text-sm`}>{busy ? "Sending…" : "Send report"}</button>
          </div>
        </form>
      )}
      {mode === "done" && <p className="text-sm text-stone-600">Thanks. We&apos;ll look into it. You can still unmatch and block anytime.</p>}
      <p className="mt-3 text-[11px] text-stone-400">Meet in a public place and tell a friend where you&apos;re going.</p>
    </section>
  );
}

export default function Match() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const { week, ready: weekReady } = useWeek();
  const [partner, setPartner] = useState(null); // { uid, name, classYear }

  useEffect(() => { if (ready && !user) router.replace("/"); }, [ready, user, router]);

  // Only people with a mutual pick (and no block) can be here.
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
        <div className="space-y-4">
          <DateIdea first={first} />
          <Safety user={user} partnerUid={partner.uid} first={first} />
        </div>
      </div>
      <DeleteAccount />
    </Shell>
  );
}
