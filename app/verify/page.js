"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "../lib";
import { CLASS_YEARS, auth, clearPending, completeLink, createProfile, hasProfile, isLehighEmail, isLink, logOut, readPending } from "../firebase";

const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";

export default function Verify() {
  const router = useRouter();
  const started = useRef(false);
  const [step, setStep] = useState("working"); // working | email | profile | invalid
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [classYear, setClassYear] = useState("");

  // Finishes sign-in, then creates the profile if this is a new student.
  const finish = async (addr) => {
    setStep("working");
    setError("");
    try {
      const cred = await completeLink(addr);
      if (!isLehighEmail(cred.user.email || "")) {
        await logOut();
        setError("LUMATCH is only for @lehigh.edu emails.");
        return setStep("invalid");
      }
      if (await hasProfile(cred.user.uid)) { clearPending(); return router.replace("/pick"); }
      const p = readPending();
      if (p?.name && p?.phone && p?.classYear) {
        await createProfile(cred.user, p);
        clearPending();
        return router.replace("/pick");
      }
      setStep("profile");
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

  const saveProfile = async (e) => {
    e.preventDefault();
    if (name.trim().split(/\s+/).length < 2) return setError("Enter your first and last name.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid phone number.");
    if (!classYear) return setError("Choose your class year.");
    try {
      await createProfile(auth().currentUser, { name, phone, classYear });
      clearPending();
      router.replace("/pick");
    } catch {
      setError("We couldn't save your details. Please try again.");
    }
  };

  return (
    <Shell>
      <div className="flex min-h-[85vh] flex-col justify-center md:min-h-[700px]">
        <div className="mb-8 text-center"><h1 className="text-5xl"><Logo /></h1></div>
        <div className={`${card} space-y-3 text-center`}>
          {step === "working" && <p className="animate-pulse text-rose-700">Signing you in…</p>}
          {step === "email" && (
            <form onSubmit={(e) => { e.preventDefault(); finish(email); }} className="space-y-3 text-left">
              <h2 className="text-lg font-bold">Confirm your email</h2>
              <p className="text-sm text-stone-600">Enter the @lehigh.edu email you used to join.</p>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" className={field} />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button className={`${btn} w-full`}>Continue</button>
            </form>
          )}
          {step === "profile" && (
            <form onSubmit={saveProfile} className="space-y-3 text-left">
              <h2 className="text-lg font-bold">One last step</h2>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" className={field} />
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className={field} />
              <select value={classYear} onChange={(e) => setClassYear(e.target.value)} className={field}>
                <option value="">Class year</option>
                {CLASS_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button className={`${btn} w-full`}>Finish</button>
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
