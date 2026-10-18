"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "./lib";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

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
      <div className="flex min-h-[85vh] flex-col md:min-h-[680px] justify-center">
        <div className="mb-8 text-center">
          <div className="heartbeat text-6xl">💘</div>
          <h1 className="mt-2 text-4xl"><Logo /></h1>
          <p className="mt-3 text-rose-800">Pick one person each week.<br />They only know if they picked you too.</p>
        </div>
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
          <p className="text-center text-xs text-rose-500">Demo only. All data is fake and stays in your browser.</p>
        </form>
      </div>
    </Shell>
  );
}
