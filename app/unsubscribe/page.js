"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Shell, Logo, card, btn } from "../lib";
import { BRAND } from "../brand";
import { unsubscribe } from "../firebase";

function Inner() {
  const params = useSearchParams();
  const e = params.get("e");
  const s = params.get("s");
  const [state, setState] = useState("ask"); // ask | busy | done | bad

  const go = async () => {
    setState("busy");
    try { await unsubscribe(e, s); setState("done"); } catch { setState("bad"); }
  };

  return (
    <div className={`${card} space-y-3 text-center`}>
      {!e || !s || state === "bad" ? (
        <>
          <h1 className="text-lg font-bold">This link isn&apos;t valid</h1>
          <p className="text-sm text-stone-600">Open the unsubscribe link from the email again, or just reply to it and we&apos;ll take care of it.</p>
        </>
      ) : state === "done" ? (
        <>
          <h1 className="text-lg font-bold">You&apos;re unsubscribed</h1>
          <p className="text-sm text-stone-600">We won&apos;t send you notes or reveal reminders from {BRAND} anymore.</p>
        </>
      ) : (
        <>
          <h1 className="text-lg font-bold">Unsubscribe from {BRAND} emails?</h1>
          <p className="text-sm text-stone-600">You won&apos;t get anonymous notes or reveal reminders. Sign-in codes still work if you ever join.</p>
          <button onClick={go} disabled={state === "busy"} className={`${btn} w-full`}>{state === "busy" ? "Working…" : "Unsubscribe"}</button>
        </>
      )}
    </div>
  );
}

export default function Unsubscribe() {
  return (
    <Shell>
      <div className="flex min-h-[70vh] flex-col justify-center">
        <div className="mb-6 text-center text-xl"><Logo /></div>
        <Suspense fallback={null}><Inner /></Suspense>
      </div>
    </Shell>
  );
}
