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

// The wax seal: a scalloped disc with the heart-and-keyhole cut into it. It takes its colour from the text colour around it.
const WAX = "M50 3c6 0 8 5 13 6s10-2 14 2 1 9 4 14 8 5 9 11-4 9-4 14 3 9-1 14-9 3-13 7-3 10-9 11-9-3-14-3-8 4-14 3-7-7-11-11-10-2-13-7 1-9 0-14-5-8-4-14 8-6 10-11-1-9 3-14 10-2 14-3 7-6 11-6z";
export function Seal({ className = "", plain = false, keyColor = "#f3f1ec" }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path fill="currentColor" d={WAX} />
      {!plain && (<>
        <circle cx="50" cy="50" r="33" fill="none" stroke={keyColor} strokeOpacity=".28" strokeWidth="1.4" />
        <path fill={keyColor} d="M50 72s-18-11-23-22c-3.5-8 .8-16 8.6-16 4.8 0 8.2 2.6 10 5.8h8.8c1.8-3.2 5.2-5.8 10-5.8 7.8 0 12.1 8 8.6 16-5 11-23 22-23 22z" />
        <circle cx="50" cy="49" r="3.6" fill="currentColor" />
        <path fill="currentColor" d="M47.8 51h4.4l1.7 9h-7.8z" />
      </>)}
    </svg>
  );
}

export function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold uppercase tracking-[0.28em] text-rose-950 ${className}`}>
      <Seal plain className="h-[1em] w-[1em] shrink-0 text-pink-500" />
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

export const card = "rounded-2xl bg-white p-5 border border-rose-200";
export const btn =
  "rounded-xl bg-pink-500 px-5 py-3 font-semibold tracking-wide text-white transition hover:bg-pink-600 active:scale-[0.98] disabled:opacity-50 disabled:hover:bg-pink-500";
export const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";
export const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:border-rose-950 focus:ring-1 focus:ring-rose-950";
