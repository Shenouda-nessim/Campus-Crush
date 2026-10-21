"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Header, card, btn } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import {
  LAUNCH, claimProfile, getMyPick, getName, getStanding, isMutual, lockPick, refreshWaiting,
  saveWaitingPick, searchName, useAuth, useSignupCount, useWeek,
} from "../firebase";

const pad = (n) => String(n).padStart(2, "0");
const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";
const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";
const fmt = (ms) => new Date(ms).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Clock({ ms }) {
  const left = Math.max(0, ms);
  const parts = [
    ["days", Math.floor(left / 864e5)],
    ["hours", Math.floor((left % 864e5) / 36e5)],
    ["min", Math.floor((left % 36e5) / 6e4)],
    ["sec", Math.floor((left % 6e4) / 1e3)],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {parts.map(([label, v]) => (
        <div key={label} className="rounded-xl bg-rose-950 py-3 text-white">
          <div className="font-mono text-2xl font-bold tabular-nums">{pad(v)}</div>
          <div className="text-[10px] uppercase tracking-widest text-white/60">{label}</div>
        </div>
      ))}
    </div>
  );
}

async function shareApp() {
  const data = { title: "LUMATCH", text: "LUMATCH: pick someone in secret. It only matches if they picked you too.", url: window.location.origin };
  try {
    if (navigator.share) return await navigator.share(data);
    await navigator.clipboard.writeText(`${data.text} ${data.url}`);
    return "copied";
  } catch {}
}

function Waitlist({ user, opensAt, now }) {
  const count = useSignupCount();
  const [copied, setCopied] = useState(false);
  return (
    <Shell size="wide">
      <Header />
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className={`${card} text-center`}>
          <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">You&apos;re on the list</div>
          <h1 className="mt-1 text-2xl font-bold">Welcome, {user.name.split(" ")[0] || "friend"}</h1>
          <p className="mt-2 text-sm text-stone-600">Picking opens <b>{fmt(opensAt)}</b>.</p>
          <div className="mt-5"><Clock ms={opensAt - now} /></div>
          <JoinStat count={count} early="You're early. Invite friends to boost your odds of a match." className="mt-5 justify-center" />
          <p className="mt-2 text-xs text-stone-500">The more students who join, the better your odds of a match.</p>
          <button onClick={async () => { if ((await shareApp()) === "copied") setCopied(true); }} className={`${btn} mt-4 w-full`}>{copied ? "Link copied" : "Invite a friend"}</button>
        </div>
        <HowItWorks />
      </div>
      <DeleteAccount />
    </Shell>
  );
}

function HowItWorks() {
  return (
    <div className={`${card} space-y-2 text-sm text-stone-600`}>
      <div className="font-bold text-rose-950">How it works</div>
      <p><b>1.</b> Search your crush&apos;s full name and pick them. You can change your pick until it locks, and it carries over week to week.</p>
      <p><b>2.</b> Your pick is a secret. They only find out if they picked you too.</p>
      <p><b>3.</b> If it&apos;s mutual, you both get a match and 48 hours to connect.</p>
    </div>
  );
}

export default function Pick() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const { week, ready: weekReady } = useWeek();
  const now = useNow();
  const count = useSignupCount();
  const [pick, setPick] = useState(undefined);        // undefined = loading, null = none
  const [target, setTarget] = useState(null);         // who I picked (null for a saved pick)
  const [standing, setStanding] = useState(null);     // last week's pick, offered for one-tap keep
  const [waiting, setWaiting] = useState(false);      // I have a saved pick on someone not here yet
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);       // null = haven't searched
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [crushEmail, setCrushEmail] = useState("");
  const [waitMsg, setWaitMsg] = useState("");
  const [waitBusy, setWaitBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seen, setSeen] = useState(null);             // match | none, once revealed
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  // Load this week's state. First make sure my profile is searchable and any saved picks are live.
  useEffect(() => {
    if (!user?.hasProfile || !week) return;
    let live = true;
    (async () => {
      try {
        if (!sessionStorage.getItem("lum_claimed")) { await claimProfile(); sessionStorage.setItem("lum_claimed", "1"); }
      } catch {}
      try { const r = await refreshWaiting(); if (live) setWaiting(!!r.saved); } catch {}
      try {
        const p = await getMyPick(week, user.uid);
        if (!live) return;
        setPick(p);
        if (p && !p.viaWaiting) setTarget(await getName(p.to));
        if (!p) {
          const st = await getStanding(user.uid);
          if (st && live) { const info = await getName(st); if (info) setStanding({ uid: st, ...info }); }
        }
        try { setSeen(localStorage.getItem(`lum_seen_${week.id}`)); } catch {}
      } catch { if (live) setPick(null); }
    })();
    return () => { live = false; };
  }, [user, week]);

  const doSearch = async (e) => {
    e.preventDefault();
    setSearchError(""); setResults(null); setWaitMsg("");
    setSearching(true);
    try {
      const r = await searchName(q);
      if (r.tooShort) setSearchError("Enter their first and last name.");
      else setResults(r.results || []);
    } catch (err) {
      const c = err?.code;
      setSearchError(
        c === "cooldown" ? "You've searched a lot in a row. Try again in an hour."
        : c === "daily-limit" ? "That's the search limit for today. Try again tomorrow."
        : c === "not-configured" ? "Search isn't available yet. Please check back soon."
        : "Something went wrong. Please try again."
      );
    }
    setSearching(false);
  };

  const choose = async (person) => {
    setBusy(true); setError("");
    try {
      await lockPick(week, user.uid, person.uid);
      setPick({ week: week.id, from: user.uid, to: person.uid });
      setTarget(person);
      setConfirming(null); setEditing(false); setResults(null); setQ(""); setStanding(null);
    } catch {
      setError("We couldn't save your pick. Picking may have just locked. Try again.");
    }
    setBusy(false);
  };

  const saveWaiting = async (e) => {
    e.preventDefault();
    setWaitBusy(true); setWaitMsg("");
    try {
      await saveWaitingPick(crushEmail);
      setWaiting(true);
      setWaitMsg("Saved. Nothing was sent to them. If they join and pick you back, it's a match.");
      setCrushEmail("");
    } catch (err) {
      const c = err?.code;
      setWaitMsg(
        c === "not-lehigh" ? "Use their @lehigh.edu email address."
        : c === "not-yourself" ? "That's your own email."
        : c === "too-soon" ? "You can change your saved pick once a week."
        : c === "limit" ? "You've changed your saved pick as many times as allowed this semester."
        : "We couldn't save that. Please try again."
      );
    }
    setWaitBusy(false);
  };

  const reveal = () => {
    setChecking(true);
    setTimeout(async () => {
      const mutual = await isMutual(week, user.uid, pick.to);
      const result = mutual ? "match" : "none";
      try { localStorage.setItem(`lum_seen_${week.id}`, result); } catch {}
      setSeen(result);
      setChecking(false);
      if (mutual) setTimeout(() => router.push("/match"), 2500);
    }, 2800);
  };

  if (!ready || !user || !weekReady) return null;
  if (!user.hasProfile) return null;
  if (!week || now < week.opensAt) return <Waitlist user={user} opensAt={week ? week.opensAt : LAUNCH.getTime()} now={now} />;
  if (pick === undefined) return null;

  const first = (target?.name || "them").split(" ")[0];
  const savedPick = !!pick?.viaWaiting;
  const open = now < week.locksAt;

  let body;
  if (now >= week.revealAt) {
    // ---- Reveal ----
    if (!pick) {
      body = (
        <div className={`${card} text-center`}>
          <h2 className="text-xl font-bold">No pick this week</h2>
          <p className="mt-1 text-sm text-stone-600">Picking is closed. A new week starts soon, and you can pick then.</p>
        </div>
      );
    } else if (checking) {
      body = (
        <div className={`${card} pop-in py-10 text-center`}>
          <div className="text-xs uppercase tracking-widest text-stone-500">Reveal</div>
          <h2 className="mt-2 animate-pulse text-2xl font-bold">Checking picks…</h2>
          <div className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-rose-100"><div className="fill-bar h-full bg-pink-500" /></div>
        </div>
      );
    } else if (seen === "match") {
      body = (
        <div className={`${card} pop-in text-center`}>
          <h2 className="mt-2 text-3xl font-extrabold text-rose-600">It&apos;s a match!</h2>
          <p className="mt-1">{savedPick ? "You and the person you saved picked each other." : `You and ${target?.name} picked each other.`}</p>
          <button onClick={() => router.push("/match")} className={`${btn} mt-4`}>Go to your match →</button>
        </div>
      );
    } else if (seen === "none") {
      body = (
        <div className={`${card} pop-in text-center`}>
          <h2 className="mt-2 text-xl font-bold">No match this week.</h2>
          <p className="mt-1 text-rose-800">Nobody ever knows who you picked.</p>
          <p className="mt-3 text-sm text-stone-500">Your pick stays saved. Next week you can keep it in one tap, or choose someone new.</p>
        </div>
      );
    } else {
      body = (
        <div className={`${card} pop-in py-8 text-center`}>
          <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">Your reveal is ready</div>
          <h2 className="mt-2 text-xl font-bold">{savedPick ? "Your saved pick" : `You picked ${target?.name}`}</h2>
          <p className="mt-1 text-sm text-stone-600">Ready to find out if it&apos;s mutual?</p>
          <button onClick={reveal} className={`${btn} mt-5`}>Open my result</button>
        </div>
      );
    }
  } else if (pick && !editing) {
    // ---- Picked: locked in (changeable until the lock) ----
    body = (
      <div className={`${card} pop-in text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">{savedPick ? "Your saved pick" : "You picked"}</div>
        <h2 className="mt-1 text-xl font-bold">{savedPick ? "Waiting in secret" : target?.name || "…"}</h2>
        <p className="mt-2 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">Only you know. They&apos;ll only find out if they picked you too.</p>
        <p className="mt-4 text-xs uppercase tracking-widest text-stone-500">Results</p>
        <p className="mb-2 text-sm text-stone-600">{fmt(week.revealAt)}</p>
        <Clock ms={week.revealAt - now} />
        {open && (
          <>
            <button onClick={() => setEditing(true)} className={`${ghost} mt-4`}>Change my pick</button>
            <p className="mt-2 text-xs text-stone-400">You can change it until {fmt(week.locksAt)}.</p>
          </>
        )}
      </div>
    );
  } else if (!open) {
    // ---- Locked, no pick ----
    body = (
      <div className={`${card} text-center`}>
        <h2 className="text-xl font-bold">Picks are locked for this week</h2>
        <p className="mt-1 text-sm text-stone-600">Results come {fmt(week.revealAt)}. Next week you can pick again.</p>
      </div>
    );
  } else if (confirming) {
    // ---- Confirm ----
    body = (
      <div className={`${card} pop-in text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">Confirm your pick</div>
        <h2 className="mt-1 text-2xl font-bold">{confirming.name}</h2>
        <p className="mt-1 text-sm text-rose-700">{confirming.classYear}{confirming.handle ? ` · ${confirming.handle}` : ""}</p>
        <p className="mt-3 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">
          Only you will ever know. You can change this until {fmt(week.locksAt)}. Results come {fmt(week.revealAt)}.
        </p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <button onClick={() => choose(confirming)} disabled={busy} className={`${btn} mt-4 w-full`}>{busy ? "Saving…" : "Pick them"}</button>
        <button onClick={() => { setConfirming(null); setError(""); }} className={`${ghost} mt-2`}>Go back</button>
      </div>
    );
  } else {
    // ---- Find your crush ----
    body = (
      <div className="space-y-4">
        {standing && !editing && (
          <div className={`${card} text-center`}>
            <div className="text-xs uppercase tracking-widest text-stone-500">Last time you picked</div>
            <h2 className="mt-1 text-xl font-bold">{standing.name}</h2>
            <p className="text-sm text-rose-700">{standing.classYear}</p>
            <button onClick={() => choose({ uid: standing.uid, ...standing })} disabled={busy} className={`${btn} mt-3 w-full`}>Keep {standing.name.split(" ")[0]} this week</button>
            <p className="mt-2 text-xs text-stone-400">Or search someone new below.</p>
          </div>
        )}

        <form onSubmit={doSearch} className={`${card} space-y-3`}>
          <h2 className="font-bold">Is your crush on LUMATCH?</h2>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type their full name" className={field} autoComplete="off" />
          {searchError && <p className="text-sm text-red-600">{searchError}</p>}
          <button disabled={searching || q.trim().length < 3} className={`${btn} w-full`}>{searching ? "Searching…" : "Search"}</button>
          <p className="text-xs text-stone-400">Exact full names only. Nobody is ever told you searched.</p>
        </form>

        {results && results.length > 0 && (
          <ul className="space-y-3">
            {results.map((s) => (
              <li key={s.uid} className={`${card} flex items-center gap-4 !p-4`}>
                <div className="flex-1">
                  <div className="text-lg font-semibold">{s.name}</div>
                  <div className="text-sm text-rose-700">{s.classYear}{s.handle ? ` · ${s.handle}` : ""}</div>
                </div>
                <button onClick={() => setConfirming(s)} className={`${btn} !px-4 !py-2 text-sm`}>Pick</button>
              </li>
            ))}
            <li className="text-center text-xs text-stone-400">Not the right person? Check the class year and email name.</li>
          </ul>
        )}

        {results && results.length === 0 && (
          <div className={`${card} space-y-3`}>
            <h2 className="font-bold">Not on LUMATCH yet</h2>
            <p className="text-sm text-stone-600">
              Save them anyway. If they join later and pick you back, it&apos;s a match. <b>Nothing is sent to them</b>, and they&apos;ll never know you saved them.
            </p>
            <form onSubmit={saveWaiting} className="space-y-2">
              <input type="email" value={crushEmail} onChange={(e) => setCrushEmail(e.target.value)} placeholder="Their @lehigh.edu email" className={field} />
              <button disabled={waitBusy || !crushEmail} className={`${btn} w-full`}>{waitBusy ? "Saving…" : "Save my pick"}</button>
            </form>
            {waitMsg && <p className={`text-sm ${waitMsg.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{waitMsg}</p>}
            <div className="rounded-xl bg-rose-50 p-3 text-sm text-stone-600">
              Want them to find LUMATCH? Share it with a group chat or your story. Don&apos;t send it only to them, or it gives you away.
              <button onClick={async () => { if ((await shareApp()) === "copied") setCopied(true); }} className="mt-2 block text-sm font-semibold text-rose-600 underline">
                {copied ? "Link copied" : "Share LUMATCH"}
              </button>
            </div>
          </div>
        )}

        {waiting && (
          <p className="rounded-xl border border-rose-200 bg-white p-3 text-center text-sm text-stone-600">
            You have a saved pick waiting. It stays private.
          </p>
        )}
        {editing && <button onClick={() => { setEditing(false); setResults(null); }} className={ghost}>Keep my current pick</button>}
      </div>
    );
  }

  return (
    <Shell>
      <Header />
      <h1 className="text-2xl font-bold">This week&apos;s pick</h1>
      <div className="mb-4 mt-1"><JoinStat count={count} /></div>
      {body}
      {now < week.locksAt && !confirming && <p className="mt-4 text-center text-xs text-stone-500">Picks lock {fmt(week.locksAt)}.</p>}
      <DeleteAccount />
    </Shell>
  );
}

