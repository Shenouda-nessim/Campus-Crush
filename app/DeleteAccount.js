"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteMyAccount, logOut } from "./firebase";

// Two-step "delete my account": removes the profile, picks, saved pick and sign-in for good.
export function DeleteAccount() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteMyAccount();
      await logOut().catch(() => {});
      router.replace("/");
    } catch {
      setError("We couldn't delete your account just now. Please try again.");
      setBusy(false);
    }
  };

  if (step === 0) {
    return (
      <button onClick={() => setStep(1)} className="mt-8 block w-full text-center text-xs text-stone-400 underline">
        Delete my account
      </button>
    );
  }
  return (
    <div className="mt-8 rounded-2xl border border-rose-200 bg-white p-4 text-center text-sm">
      <p className="font-semibold text-rose-950">Delete your account?</p>
      <p className="mt-1 text-stone-600">This permanently removes your profile, your picks and any saved pick. It can&apos;t be undone.</p>
      <p className="mt-3 text-stone-600">To confirm, type <b>DELETE</b> below.</p>
      <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" aria-label="Type DELETE to confirm" className="mt-2 w-full rounded-xl border border-rose-200 px-3 py-2 text-center outline-none focus:ring-2 focus:ring-pink-400" />
      {error && <p className="mt-2 text-red-600">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={() => { setStep(0); setTyped(""); }} disabled={busy} className="flex-1 rounded-xl border border-rose-300 bg-white py-2 font-semibold text-rose-800">Keep my account</button>
        <button onClick={run} disabled={busy || typed.trim().toUpperCase() !== "DELETE"} className="flex-1 rounded-xl bg-rose-950 py-2 font-semibold text-white disabled:opacity-50">{busy ? "Deleting…" : "Delete everything"}</button>
      </div>
    </div>
  );
}
