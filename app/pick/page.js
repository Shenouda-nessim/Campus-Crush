"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Header, card, btn } from "../lib";
import { LAUNCH, getDirectory, getMyPick, getName, isMutual, lockPick, useAuth, useSignupCount, useWeek } from "../firebase";

const pad = (n) => String(n).padStart(2, "0");
const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";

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

const fmt = (ms) => new Date(ms).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

function Waitlist({ user, opensAt, now }) {
  const count = useSignupCount();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const data = { title: "LUMATCH", text: "Join LUMATCH: pick one Lehigh student a week. They only know if they picked you too.", url: window.location.origin };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(`${data.text} ${data.url}`);
      setCopied(true);
    } catch {}
  };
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
        <button onClick={share} className={`${btn} mt-4 w-full`}>{copied ? "Link copied" : "Invite a friend"}</button>
      </div>
      <HowItWorks />
      </div>
    </Shell>
  );
}

function HowItWorks() {
  return (
    <div className={`${card} mt-4 space-y-2 text-sm text-stone-600 md:mt-0`}>
      <div className="font-bold text-rose-950">How it works</div>
      <p><b>1.</b> Pick the person you like. You get one pick a week, no photos, just a name.</p>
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
  const [pick, setPick] = useState(undefined);        // undefined = loading, null = none
  const [target, setTarget] = useState(null);         // directory entry of who I picked
  const [people, setPeople] = useState([]);
  const [q, setQ] = useState("");
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seen, setSeen] = useState(null);             // match | none, once revealed
  const [checking, setChecking] = useState(false);

  useEffect(() => { if (ready && !user) router.replace("/"); }, [ready, user, router]);

  // Load my pick for this week.
  useEffect(() => {
    if (!user || !week) return;
    let live = true;
    (async () => {
      try {
        const p = await getMyPick(week, user.uid);
        if (!live) return;
        setPick(p);
        if (p) setTarget(await getName(p.to));
        try { setSeen(localStorage.getItem(`lum_seen_${week.id}`)); } catch {}
      } catch { if (live) setPick(null); }
    })();
    return () => { live = false; };
  }, [user, week]);

  // Load the pick list while picking is open and I haven't picked.
  const open = week && now >= week.opensAt && now < week.revealAt;
  useEffect(() => {
    if (!user || !open || pick !== null || people.length) return;
    getDirectory().then((d) => setPeople(d.filter((p) => p.id !== user.uid).sort((a, b) => a.name.localeCompare(b.name)))).catch(() => {});
  }, [user, open, pick, people.length]);

  const lock = async () => {
    setBusy(true); setError("");
    try {
      await lockPick(week, user.uid, confirming.id);
      setPick({ week: week.id, from: user.uid, to: confirming.id });
      setTarget(confirming);
      setConfirming(null);
    } catch {
      setError("We couldn't lock in your pick. Picking may have just closed. Try again.");
    }
    setBusy(false);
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
  if (!user.hasProfile) {
    return (
      <Shell><Header />
        <div className={`${card} text-center text-sm text-stone-600`}>We couldn&apos;t find your profile. Please sign out and join again.</div>
      </Shell>
    );
  }
  if (!week || now < week.opensAt) return <Waitlist user={user} opensAt={week ? week.opensAt : LAUNCH.getTime()} now={now} />;
  if (pick === undefined) return null;

  const list = people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  const first = (target?.name || "them").split(" ")[0];

  let body;
  let listMode = false;
  if (now >= week.revealAt) {
    if (!pick) {
      body = (
        <div className={`${card} text-center`}>
          <h2 className="text-xl font-bold">No pick this week</h2>
          <p className="mt-1 text-sm text-stone-600">Picking is closed. Come back next week and choose someone.</p>
        </div>
      );
    } else if (checking) {
      body = (
        <div className={`${card} pop-in py-10 text-center`}>
          <div className="text-xs uppercase tracking-widest text-stone-500">Reveal</div>
          <h2 className="mt-2 animate-pulse text-2xl font-bold">Checking picks…</h2>
          <p className="mt-1 text-sm text-stone-500">Did {first} pick you too?</p>
          <div className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-rose-100"><div className="fill-bar h-full bg-pink-500" /></div>
        </div>
      );
    } else if (seen === "match") {
      body = (
        <div className={`${card} pop-in text-center`}>
          <h2 className="mt-2 text-3xl font-extrabold text-rose-600">It&apos;s a match!</h2>
          <p className="mt-1">You and {target?.name} picked each other.</p>
          <button onClick={() => router.push("/match")} className={`${btn} mt-4`}>Go to your match →</button>
        </div>
      );
    } else if (seen === "none") {
      body = (
        <div className={`${card} pop-in text-center`}>
          <h2 className="mt-2 text-xl font-bold">No match this week.</h2>
          <p className="mt-1 text-rose-800">Nobody ever knows you picked them.</p>
          <p className="mt-3 text-sm text-stone-500">A new week starts soon. You can pick again.</p>
        </div>
      );
    } else {
      body = (
        <div className={`${card} pop-in py-8 text-center`}>
          <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">Your reveal is ready</div>
          <h2 className="mt-2 text-xl font-bold">You picked {target?.name}</h2>
          <p className="mt-1 text-sm text-stone-600">Ready to find out if they picked you too?</p>
          <button onClick={reveal} className={`${btn} mt-5`}>Open my result</button>
        </div>
      );
    }
  } else if (pick) {
    body = (
      <div className={`${card} pop-in text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">You picked</div>
        <h2 className="mt-1 text-xl font-bold">{target?.name || "…"}</h2>
        <p className="mt-2 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">Your pick is locked in. They&apos;ll only know if they picked you too.</p>
        <p className="mt-4 text-xs uppercase tracking-widest text-stone-500">Results</p>
        <p className="mb-2 text-sm text-stone-600">{fmt(week.revealAt)}</p>
        <Clock ms={week.revealAt - now} />
      </div>
    );
  } else if (confirming) {
    body = (
      <div className={`${card} pop-in text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">Confirm your pick</div>
        <h2 className="mt-1 text-2xl font-bold">{confirming.name}</h2>
        <p className="mt-1 text-sm text-rose-700">{confirming.classYear}</p>
        <p className="mt-3 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">
          You get one pick a week, and you can&apos;t change it once it&apos;s locked in. Results come {fmt(week.revealAt)}.
        </p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <button onClick={lock} disabled={busy} className={`${btn} mt-4 w-full`}>{busy ? "Locking in…" : "Lock in my pick"}</button>
        <button onClick={() => { setConfirming(null); setError(""); }} className={`${ghost} mt-2`}>Go back</button>
      </div>
    );
  } else {
    listMode = true;
    body = (
      <>
        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…"
          className="mb-4 w-full rounded-xl border border-rose-200 bg-white px-5 py-3 outline-none focus:ring-2 focus:ring-pink-400 md:max-w-md"
        />
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {list.map((s) => (
            <li key={s.id} className={`${card} flex items-center gap-4 !p-4`}>
              <div className="flex-1">
                <div className="text-lg font-semibold">{s.name}</div>
                <div className="text-sm text-rose-700">{s.classYear}</div>
              </div>
              <button onClick={() => setConfirming(s)} className={`${btn} !px-4 !py-2 text-sm`}>Pick</button>
            </li>
          ))}
          {people.length === 0 && <li className="text-center text-sm text-stone-500 md:col-span-full">No one else has joined yet. Invite friends!</li>}
          {people.length > 0 && list.length === 0 && <li className="text-center text-stone-500 md:col-span-full">No students found.</li>}
        </ul>
      </>
    );
  }

  return (
    <Shell size="wide">
      <Header />
      <h1 className={`text-2xl font-bold ${listMode ? "" : "md:text-center"}`}>This week&apos;s pick</h1>
      <p className={`mb-4 text-sm text-rose-700 ${listMode ? "" : "md:text-center"}`}>No photos. No profiles. Just a name, so you have to actually know them. One pick per week.</p>
      {listMode ? body : <div className="mx-auto w-full max-w-md">{body}</div>}
      {!pick && open && !confirming && <p className="mt-4 text-center text-xs text-stone-500">Picking closes {fmt(week.revealAt)}.</p>}
    </Shell>
  );
}
