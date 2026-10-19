"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "./lib";

const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";
const DEMO_CODE = "123456";

export default function SignUp() {
  const router = useRouter();
  const [step, setStep] = useState("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const sendCode = (e) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (name.trim().split(/\s+/).length < 2) return setError("Enter your first and last name.");
    if (!/^[^\s@]+@lehigh\.edu$/.test(clean)) return setError("Please use your @lehigh.edu email.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid phone number.");
    if (!agree) return setError("Please agree to the Terms and Privacy Policy to continue.");
    setError("");
    setStep("code");
  };

  const verify = (e) => {
    e.preventDefault();
    if (code.trim() !== DEMO_CODE) return setError("That code isn't right. Try again.");
    localStorage.setItem(
      "lumatch_user",
      JSON.stringify({ email: email.trim().toLowerCase(), name: name.trim(), phone: phone.trim(), verified: true })
    );
    router.push("/pick");
  };

  return (
    <Shell>
      <div className="flex min-h-[85vh] flex-col justify-center md:min-h-[700px]">
        <div className="mb-8 text-center">
          <h1 className="mt-2 text-5xl"><Logo /></h1>
          <p className="mt-3 text-rose-800">Pick one person each week.<br />They only know if they picked you too.</p>
        </div>
        <p className="mb-5 flex items-center justify-center gap-2 text-sm text-stone-600">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span><b className="text-rose-600">37</b> matches made this week</span>
        </p>

        {step === "form" ? (
          <form onSubmit={sendCode} className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">Join LUM</h2>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" className={field} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" className={field} />
            <div>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className={field} />
              <p className="mt-1 text-xs text-stone-500">Used to notify you of results and, only if you both agree, to swap numbers with a match.</p>
            </div>
            <label className="flex items-start gap-2 text-xs text-stone-600">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-rose-600" />
              <span>
                I am a Lehigh student, I&apos;m 18 or older, and I agree to the{" "}
                <Link href="/terms" className="font-semibold text-rose-600 underline">Terms</Link> and{" "}
                <Link href="/privacy" className="font-semibold text-rose-600 underline">Privacy Policy</Link>, including texts about my results.
              </span>
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button className={`${btn} w-full`}>Send verification code</button>
          </form>
        ) : (
          <form onSubmit={verify} className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">Verify your email</h2>
            <p className="text-sm text-stone-600">We sent a 6-digit code to <b>{email.trim().toLowerCase()}</b>. Enter it to confirm you&apos;re a Lehigh student.</p>
            <input
              inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456" className={`${field} text-center text-2xl tracking-[0.4em]`}
            />
            <p className="rounded-lg bg-rose-50 p-2 text-center text-xs text-stone-500">Demo mode: no email is sent. Use code <b>{DEMO_CODE}</b>.</p>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button className={`${btn} w-full`}>Verify and continue</button>
            <button type="button" onClick={() => { setStep("form"); setCode(""); setError(""); }} className="w-full text-sm text-stone-500 underline">
              Use a different email
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-stone-500">
          <Link href="/terms" className="underline">Terms</Link> · <Link href="/privacy" className="underline">Privacy</Link>
        </p>
      </div>
    </Shell>
  );
}
