"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logOut } from "./firebase";
import { BRAND } from "./brand";

// Tiny localStorage-backed state hook. `ready` is false until the client has read storage.
export function useStored(key, initial) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, [key]);
  const set = (next) => {
    setValue((prev) => {
      const v = typeof next === "function" ? next(prev) : next;
      try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
      return v;
    });
  };
  return [value, set, ready];
}

export function Shell({ children, size = "narrow" }) {
  return (
    <div className="min-h-screen bg-rose-100 text-rose-950">
      <div className={`mx-auto w-full px-4 py-6 ${size === "wide" ? "max-w-md md:max-w-5xl md:px-8 md:py-10" : size === "prose" ? "max-w-md md:max-w-2xl md:py-10" : size === "app" ? "max-w-md md:max-w-4xl md:px-8 md:py-10" : "max-w-md md:py-10"}`}>
        {children}
      </div>
    </div>
  );
}

export function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold uppercase tracking-[0.12em] text-rose-950 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-[0.9em] w-[0.9em] shrink-0 text-pink-500" fill="currentColor" aria-hidden="true">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.2 2.4h3.6C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" />
      </svg>
      {BRAND}
    </span>
  );
}

export function Header({ children }) {
  const router = useRouter();
  const out = async () => { await logOut(); router.replace("/"); };
  return (
    <header className="mb-5 flex items-center justify-between gap-2">
      <Logo className="text-lg sm:text-xl" />
      <div className="flex shrink-0 items-center gap-2">
        {children}
        <button onClick={out} className="rounded-full border border-rose-300 bg-white/60 px-3 py-1.5 text-xs text-rose-700 hover:bg-white">
          Sign out
        </button>
      </div>
    </header>
  );
}

export const card = "rounded-2xl bg-white p-5 border border-rose-200 shadow-sm";
export const btn =
  "rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:hover:scale-100";
export const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";
export const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";

// Real numbers only. Below 100 we show a plain trust line instead, so a small launch doesn't look empty.
export function JoinStat({ stats, className = "", early = "Open to Lehigh students, verified with your @lehigh.edu email" }) {
  const week = stats?.thisWeek || 0;
  const total = stats?.total || 0;
  const text =
    week >= 100 ? <><b className="text-rose-600">{week}</b> Lehigh students joined this week</>
    : total >= 100 ? <><b className="text-rose-600">{total}</b> Lehigh students have joined</>
    : early;
  return (
    <p className={`flex items-center gap-2 text-sm text-stone-600 ${className}`}>
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span>{text}</span>
    </p>
  );
}
