"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, useStored, STUDENTS, PICKED_YOU, card, btn } from "../lib";
import { LAUNCH, useAuth, useSignupCount } from "../firebase";

const pad = (n) => String(n).padStart(2, "0");

function Waitlist({ user }) {
  const count = useSignupCount();
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, LAUNCH.getTime() - now);
  const parts = [
    ["days", Math.floor(left / 864e5)],
    ["hours", Math.floor((left % 864e5) / 36e5)],
    ["min", Math.floor((left % 36e5) / 6e4)],
    ["sec", Math.floor((left % 6e4) / 1e3)],
  ];
  const share = async () => {
    const data = { title: "LUM", text: "Join LUM: pick one Lehigh student a week. They only know if they picked you too.", url: window.location.origin };
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(`${data.text} ${data.url}`);
      setCopied(true);
    } catch {}
  };
  return (
    <Shell>
      <Header />
      <div className={`${card} text-center`}>
        <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">You&apos;re on the list</div>
        <h1 className="mt-1 text-2xl font-bold">Welcome, {user.name.split(" ")[0] || "friend"}</h1>
        <p className="mt-2 text-sm text-stone-600">Picking opens on <b>{LAUNCH.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</b>. We&apos;ll text you when it does.</p>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {parts.map(([label, v]) => (
            <div key={label} className="rounded-xl bg-rose-950 py-3 text-white">
              <div className="font-mono text-2xl font-bold tabular-nums">{pad(v)}</div>
              <div className="text-[10px] uppercase tracking-widest text-white/60">{label}</div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-sm text-stone-600">
          <b className="text-rose-600">{count ?? "…"}</b> {count === 1 ? "student has" : "students have"} joined so far. The more who join, the better your odds.
        </p>
        <button onClick={share} className={`${btn} mt-4 w-full`}>{copied ? "Link copied" : "Invite a friend"}</button>
      </div>
      <div className={`${card} mt-4 space-y-2 text-sm text-stone-600`}>
        <div className="font-bold text-rose-950">How it works</div>
        <p><b>1.</b> Each week, pick one person. No photos, no profiles, just a name.</p>
        <p><b>2.</b> Your pick is private. They only find out if they picked you too.</p>
        <p><b>3.</b> If it&apos;s mutual, you both get a match and 48 hours to connect.</p>
      </div>
    </Shell>
  );
}

function LiveCount() {
  const [n, setN] = useState(412);
  useEffect(() => {
    let t;
    const tick = () => {
      setN((v) => v + 1 + Math.floor(Math.random() * 2));
      t = setTimeout(tick, 1500 + Math.random() * 2500);
    };
    t = setTimeout(tick, 2000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm">
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      <span><b className="tabular-nums">{n}</b> students have locked in a pick this week</span>
    </div>
  );
}

export default function Pick() {
  const router = useRouter();
  const { user, ready: userReady } = useAuth();
  const [pick, setPick] = useStored("lumatch_pick", null);
  const [result, setResult] = useStored("lumatch_result", null);
  const [, setMatchedAt] = useStored("lumatch_matched_at", null);
  const [pickedAt, setPickedAt] = useStored("lumatch_picked_at", null);
  const [confirming, setConfirming] = useState(null);
  const [q, setQ] = useState("");
  const [revealing, setRevealing] = useState(false);

  useEffect(() => { if (userReady && !user) router.replace("/"); }, [userReady, user, router]);

  const list = STUDENTS.filter((s) =>
    `${s.name} ${s.year}`.toLowerCase().includes(q.toLowerCase())
  );
  const picked = STUDENTS.find((s) => s.id === pick);
  const toConfirm = STUDENTS.find((s) => s.id === confirming);
  const lock = () => { setPick(confirming); setPickedAt(Date.now()); setConfirming(null); };
  const msLeft = pickedAt ? Math.max(0, pickedAt + 7 * 864e5 - Date.now()) : 7 * 864e5;
  const days = Math.floor(msLeft / 864e5), hrs = Math.floor((msLeft % 864e5) / 36e5);

  const reveal = () => {
    setRevealing(true);
    setTimeout(() => {
      const matched = PICKED_YOU.includes(pick);
      setResult({ matched, id: pick });
      if (matched) {
        setMatchedAt(Date.now());
        setTimeout(() => router.push("/match"), 2500);
      }
      setRevealing(false);
    }, 2800);
  };

  if (!userReady || !user) return null;
  if (Date.now() < LAUNCH.getTime()) return <Waitlist user={user} />;

  return (
    <Shell>
      <Header demo />
      <h1 className="text-2xl font-bold">This week&apos;s pick</h1>
      <p className="mb-4 text-sm text-rose-700">No photos. No profiles. Just a name, so you have to actually know them. One pick per week.</p>

      {result ? (
        <div className={`${card} pop-in text-center`}>
          <p className="mb-2 text-xs text-stone-500">37 mutual matches across campus this week</p>
          {result.matched ? (
            <>
              <h2 className="mt-2 text-3xl font-extrabold text-rose-600">It&apos;s a match!</h2>
              <p className="mt-1">You and {STUDENTS.find((s) => s.id === result.id).name} picked each other.</p>
              <button onClick={() => router.push("/match")} className={`${btn} mt-4`}>Go to your match →</button>
            </>
          ) : (
            <>
              <h2 className="mt-2 text-xl font-bold">No match this week.</h2>
              <p className="mt-1 text-rose-800">Nobody ever knows you picked them.</p>
            </>
          )}
        </div>
      ) : revealing ? (
        <div className={`${card} pop-in py-10 text-center`}>
          <div className="text-xs uppercase tracking-widest text-stone-500">Friday Reveal</div>
          <h2 className="mt-2 animate-pulse text-2xl font-bold">Checking picks…</h2>
          <p className="mt-1 text-sm text-stone-500">Did {picked?.name.split(" ")[0]} pick you too?</p>
          <div className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-rose-100">
            <div className="fill-bar h-full bg-pink-500" />
          </div>
        </div>
      ) : picked ? (
        <>
        <LiveCount />
        <div className={`${card} pop-in text-center`}>
          <div className="text-xs uppercase tracking-widest text-stone-500">You picked</div>
          <h2 className="mt-1 text-xl font-bold">{picked.name}</h2>
          <p className="mt-2 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">
            Your pick is locked in. They&apos;ll only know if they picked you too.
          </p>
          <p className="mt-3 text-sm text-rose-800">
            Results in <b>{days}d {hrs}h</b>. You&apos;ll find out then if it&apos;s a match.
          </p>
          <button onClick={reveal} disabled={revealing} className={`${btn} mt-4`}>
            {revealing ? "Revealing…" : "Run Friday Reveal"}
          </button>
          <p className="mt-2 text-xs text-stone-500">Demo shortcut: skips ahead a week.</p>
        </div>
        </>
      ) : toConfirm ? (
        <div className={`${card} pop-in text-center`}>
          <div className="text-xs uppercase tracking-widest text-stone-500">Confirm your pick</div>
          <h2 className="mt-1 text-2xl font-bold">{toConfirm.name}</h2>
          <p className="mt-1 text-sm text-rose-700">{toConfirm.year}</p>
          <p className="mt-3 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">
            You only get one pick a week, and you can&apos;t change it once it&apos;s locked in. Results come in a week.
          </p>
          <button onClick={lock} className={`${btn} mt-4 w-full`}>Lock in my pick</button>
          <button onClick={() => setConfirming(null)} className="mt-2 w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50">
            Go back
          </button>
        </div>
      ) : (
        <>
          <LiveCount />
          <input
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…"
            className="mb-4 w-full rounded-xl border border-rose-200 bg-white px-5 py-3 outline-none focus:ring-2 focus:ring-pink-400"
          />
          <ul className="space-y-3">
            {list.map((s) => (
              <li key={s.id} className={`${card} flex items-center gap-4 !p-4`}>
                <div className="flex-1">
                  <div className="text-lg font-semibold">{s.name}</div>
                  <div className="text-sm text-rose-700">{s.year}</div>
                </div>
                <button onClick={() => setConfirming(s.id)} className={`${btn} !px-4 !py-2 text-sm`}>Pick</button>
              </li>
            ))}
            {list.length === 0 && <li className="text-center text-rose-600">No students found.</li>}
          </ul>
        </>
      )}
    </Shell>
  );
}
