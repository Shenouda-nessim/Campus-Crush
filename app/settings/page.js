"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import { getPrefs, setPrefs, useAuth } from "../firebase";

// Account settings. Deleting an account lives here, not on the main screens, so it can't be tapped by accident.
export default function Settings() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [hideLooks, setHideLooks] = useState(null);   // null until we know
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  useEffect(() => {
    if (!user?.hasProfile) return;
    getPrefs().then((p) => setHideLooks(!!p.hideLooks)).catch(() => setHideLooks(false));
  }, [user]);

  if (!ready || !user?.hasProfile) return null;

  const toggle = async () => {
    const next = !hideLooks;
    setHideLooks(next); setError("");
    try { await setPrefs(next); } catch { setHideLooks(!next); setError("We couldn't save that. Please try again."); }
  };

  return (
    <Shell size="prose">
      <Header />
      <div className={card}>
        <h1 className="text-2xl">Settings</h1>
        <p className="mt-3 text-sm text-stone-600">Signed in as <b className="text-rose-950">{user.email}</b></p>

        <div className="mt-6 flex items-start justify-between gap-4 border-t border-rose-200 pt-5">
          <div>
            <p id="looks-label" className="font-semibold text-rose-950">Hide appearance notes</p>
            <p id="looks-help" className="mt-1 text-sm text-stone-600">If someone sends you &lsquo;beautiful&rsquo; or &lsquo;really good-looking&rsquo;, you&apos;ll see &lsquo;interesting&rsquo; instead.</p>
          </div>
          <button
            role="switch" aria-checked={!!hideLooks} aria-labelledby="looks-label" aria-describedby="looks-help"
            disabled={hideLooks === null} onClick={toggle}
            className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 disabled:opacity-50 ${hideLooks ? "bg-pink-500" : "bg-rose-300"}`}
          >
            <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${hideLooks ? "translate-x-5" : ""}`} />
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <button onClick={() => router.push("/pick")} className="mt-6 text-sm font-semibold text-rose-700 underline">Back to your picks</button>
      </div>
      <DeleteAccount />
    </Shell>
  );
}
