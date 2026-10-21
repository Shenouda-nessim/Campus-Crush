"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "../lib";
import { clearPending, completeLink, hasProfile, isLehighEmail, isLink, logOut, readPending } from "../firebase";
import { BRAND } from "../brand";

const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";

// Where the emailed sign-in link lands. Works for new and returning students alike.
export default function Verify() {
  const router = useRouter();
  const started = useRef(false);
  const [step, setStep] = useState("working"); // working | email | invalid
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  const finish = async (addr) => {
    setStep("working");
    setError("");
    try {
      const cred = await completeLink(addr);
      if (!isLehighEmail(cred.user.email || "")) {
        await logOut();
        setError(`${BRAND} is only for @lehigh.edu emails.`);
        return setStep("invalid");
      }
      clearPending();
      router.replace((await hasProfile(cred.user.uid)) ? "/pick" : "/welcome");
    } catch {
      setError("That link didn't work. It may have expired, so request a new one.");
      setStep("invalid");
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!isLink()) return setStep("invalid");
    const p = readPending();
    if (p?.email) finish(p.email);
    else setStep("email");
  }, []);

  return (
    <Shell>
      <div className="flex min-h-[80vh] flex-col justify-center">
        <div className="mb-8 text-center text-3xl"><Logo /></div>
        <div className={`${card} space-y-3 text-center`}>
          {step === "working" && <p className="animate-pulse text-rose-700">Signing you in…</p>}
          {step === "email" && (
            <form onSubmit={(e) => { e.preventDefault(); finish(email); }} className="space-y-3 text-left">
              <h2 className="text-lg font-bold">Confirm your email</h2>
              <p className="text-sm text-stone-600">Enter the @lehigh.edu email you used to sign in.</p>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" className={field} />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button className={`${btn} w-full`}>Continue</button>
            </form>
          )}
          {step === "invalid" && (
            <>
              <h2 className="text-lg font-bold">Link problem</h2>
              <p className="text-sm text-stone-600">{error || "This sign-in link isn't valid. Request a new one."}</p>
              <Link href="/" className={`${btn} inline-block`}>Back to sign in</Link>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
