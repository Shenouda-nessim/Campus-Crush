"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logOut } from "./firebase";

// Fake "AI" date plans (swap for a real LLM call later).
export const DATE_PLANS = {
  food: {
    title: "Taco crawl + dessert on South Side",
    steps: ["6:00 PM: Tacos at a cozy spot on Third Street (about 10 min from campus)", "7:15 PM: Walk across the Hill-to-Hill Bridge for the skyline view", "8:00 PM: Split a dessert at a local bakery"],
  },
  fun: {
    title: "Arcade + mini-golf night",
    steps: ["6:30 PM: Arcade showdown, loser buys the snacks", "7:30 PM: Mini-golf (trash talk encouraged)", "8:30 PM: Hot chocolate and a debrief of who really won"],
  },
  chill: {
    title: "Coffee + campus sunset walk",
    steps: ["4:30 PM: Coffee on Main Street, low pressure and easy to extend", "5:30 PM: Sunset walk up the Rathbone hill", "6:15 PM: Grab a slice and see where the night goes"],
  },
  outdoors: {
    title: "Sunset hike at the Monocacy Nature Center",
    steps: ["4:00 PM: Pack snacks and a thermos of something warm", "4:30 PM: Easy loop trail, great photo spots", "6:00 PM: Hot cider afterwards and share your favorite trail songs"],
  },
};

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
      <div className={`mx-auto w-full px-4 py-6 ${size === "wide" ? "max-w-md md:max-w-5xl md:px-8 md:py-10" : size === "prose" ? "max-w-md md:max-w-2xl md:py-10" : "max-w-md md:py-10"}`}>
        {children}
      </div>
    </div>
  );
}

export function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-[0.18em] text-rose-950 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-[0.9em] w-[0.9em] text-pink-500" fill="currentColor" aria-hidden="true">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.2 2.4h3.6C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" />
      </svg>
      LUMATCH
    </span>
  );
}

export function Header() {
  const router = useRouter();
  const out = async () => { await logOut(); router.replace("/"); };
  return (
    <header className="mb-5 flex items-center justify-between">
      <Logo className="text-2xl" />
      <button onClick={out} className="rounded-full border border-rose-300 bg-white/60 px-3 py-1 text-xs text-rose-700 hover:bg-white">
        Sign out
      </button>
    </header>
  );
}

export const card = "rounded-2xl bg-white p-5 border border-rose-200 shadow-sm";
export const btn =
  "rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:hover:scale-100";

// Honest sign-up progress: the real count against a launch goal.
export const GOAL = 224;
export function GoalBar({ count, className = "" }) {
  const n = count ?? 0;
  const pct = Math.min(100, Math.round((n / GOAL) * 100));
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3 text-sm text-stone-600">
        <span><b className="text-rose-600">{n}</b> of {GOAL} Lehigh students joined</span>
        <span className="text-xs text-stone-400">goal for launch</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-rose-200">
        <div className="h-full rounded-full bg-pink-500 transition-all duration-700" style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
    </div>
  );
}
