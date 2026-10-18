"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, useStored, STUDENTS, PICKED_YOU, card, btn } from "../lib";

export default function Pick() {
  const router = useRouter();
  const [user, , userReady] = useStored("lumatch_user", null);
  const [pick, setPick] = useStored("lumatch_pick", null);
  const [result, setResult] = useStored("lumatch_result", null);
  const [, setMatchedAt] = useStored("lumatch_matched_at", null);
  const [q, setQ] = useState("");
  const [revealing, setRevealing] = useState(false);

  useEffect(() => { if (userReady && !user) router.replace("/"); }, [userReady, user, router]);

  const list = STUDENTS.filter((s) =>
    `${s.name} ${s.year}`.toLowerCase().includes(q.toLowerCase())
  );
  const picked = STUDENTS.find((s) => s.id === pick);

  const reveal = () => {
    setRevealing(true);
    setTimeout(() => {
      const matched = PICKED_YOU.includes(pick);
      setResult({ matched, id: pick });
      if (matched) {
        setMatchedAt(Date.now());
        setTimeout(() => router.push("/match"), 1800);
      }
      setRevealing(false);
    }, 1500);
  };

  if (!userReady || !user) return null;

  return (
    <Shell>
      <Header user={user} />
      <h1 className="text-2xl font-bold">This week&apos;s pick 💗</h1>
      <p className="mb-4 text-sm text-rose-700">No photos. No profiles. Just a name, so you have to actually know them. One pick per week.</p>

      {result ? (
        <div className={`${card} pop-in text-center`}>
          {result.matched ? (
            <>
              <div className="heartbeat text-6xl">💘</div>
              <h2 className="mt-2 text-2xl font-extrabold text-rose-600">It&apos;s a match!</h2>
              <p className="mt-1">You and {STUDENTS.find((s) => s.id === result.id).name} picked each other.</p>
              <button onClick={() => router.push("/match")} className={`${btn} mt-4`}>Go to your match →</button>
            </>
          ) : (
            <>
              <div className="text-5xl">🌙</div>
              <h2 className="mt-2 text-xl font-bold">No match this week.</h2>
              <p className="mt-1 text-rose-800">Nobody ever knows you picked them.</p>
            </>
          )}
        </div>
      ) : picked ? (
        <div className={`${card} pop-in text-center`}>
          <div className="text-5xl">🔒</div>
          <h2 className="mt-2 text-xl font-bold">{picked.name}</h2>
          <p className="mt-2 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">
            🔒 Your pick is locked in. They&apos;ll only know if they picked you too.
          </p>
          <button onClick={reveal} disabled={revealing} className={`${btn} mt-4`}>
            {revealing ? "Revealing… 💓" : "Run Friday Reveal"}
          </button>
          <p className="mt-2 text-xs text-rose-500">Demo shortcut: skips ahead to Friday.</p>
        </div>
      ) : (
        <>
          <input
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name…"
            className="mb-4 w-full rounded-full border border-rose-200 bg-white px-5 py-3 outline-none focus:ring-2 focus:ring-pink-400"
          />
          <ul className="space-y-3">
            {list.map((s) => (
              <li key={s.id} className={`${card} flex items-center gap-4 !p-4`}>
                <div className="flex-1">
                  <div className="text-lg font-semibold">{s.name}</div>
                  <div className="text-sm text-rose-700">{s.year}</div>
                </div>
                <button onClick={() => setPick(s.id)} className={`${btn} !px-4 !py-2 text-sm`}>Pick</button>
              </li>
            ))}
            {list.length === 0 && <li className="text-center text-rose-600">No students found.</li>}
          </ul>
        </>
      )}
    </Shell>
  );
}
