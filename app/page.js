"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "./lib";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [picks, setPicks] = useState(412);
  useEffect(() => {
    const t = setInterval(() => setPicks((v) => v + 1 + Math.floor(Math.random() * 2)), 2500);
    return () => clearInterval(t);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean.endsWith("@lehigh.edu") || clean === "@lehigh.edu") {
      setError("Please use your @lehigh.edu email.");
      return;
    }
    if (!password) { setError("Enter a password (any works in this demo)."); return; }
    const name = clean.split("@")[0].replace(/[._]/g, " ");
    localStorage.setItem("lumatch_user", JSON.stringify({ email: clean, name }));
    router.push("/pick");
  };

  return (
    <Shell>
      <div className="flex min-h-[85vh] flex-col md:min-h-[700px] justify-center">
        <div className="mb-8 text-center">
          <h1 className="mt-2 text-4xl"><Logo /></h1>
          <p className="mt-3 text-rose-800">Pick one person each week.<br />They only know if they picked you too.</p>
        </div>
        <div className="mb-5 grid grid-cols-3 gap-2 text-center">
          {[
            [picks.toLocaleString(), "picks this week"],
            ["37", "mutual matches"],
            ["1", "pick per person"],
          ].map(([num, label]) => (
            <div key={label} className="rounded-xl border border-rose-200 bg-white px-1 py-3">
              <div className="text-xl font-bold tabular-nums text-rose-600">{num}</div>
              <div className="text-[11px] leading-tight text-stone-500">{label}</div>
            </div>
          ))}
        </div>
        <p className="mb-5 flex items-center justify-center gap-2 text-xs text-stone-500">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Live at Lehigh · next reveal in 3 days
        </p>
        <form onSubmit={submit} className={`${card} space-y-4`}>
          <h2 className="text-lg font-bold">Log in to LUMATCH</h2>
          <input
            type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@lehigh.edu"
            className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400"
          />
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (anything works)"
            className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className={`${btn} w-full`}>Log in</button>
          <p className="text-center text-xs text-stone-500">Demo only. All data is fake and stays in your browser.</p>
        </form>
      </div>
    </Shell>
  );
}
