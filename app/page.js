"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Logo, card, btn } from "./lib";
import {
  CLASS_YEARS, USE_CODES, clearPending, createProfile, hasProfile, isLehighEmail, logOut, requestCode, savePending, sendLink, submitCode, useAuth, useSignupCount,
} from "./firebase";

const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";

export default function SignUp() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const count = useSignupCount();
  const [mode, setMode] = useState("join"); // join | signin | sent
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [classYear, setClassYear] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [finishing, setFinishing] = useState(false);

  useEffect(() => { if (ready && user && !finishing) router.replace("/pick"); }, [ready, user, finishing, router]);

  const submit = async (e) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (mode === "join") {
      if (name.trim().split(/\s+/).length < 2) return setError("Enter your first and last name.");
      if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid phone number.");
      if (!classYear) return setError("Choose your class year.");
      if (!agree) return setError("Please agree to the Terms and Privacy Policy to continue.");
    }
    if (!isLehighEmail(clean)) return setError("Please use your @lehigh.edu email.");
    setError("");
    setBusy(true);
    try {
      if (USE_CODES) {
        await requestCode(clean);
        setCode("");
        setMode("code");
        setBusy(false);
        return;
      }
      savePending(mode === "join" ? { email: clean, name: name.trim(), phone: phone.trim(), classYear } : { email: clean });
      await sendLink(clean);
      setMode("sent");
    } catch (err) {
      const c = err?.code;
      setError(
        c === "auth/too-many-requests" || c === "too-soon" || c === "too-many" ? "Too many tries. Please wait a minute and try again."
        : c === "not-configured" ? "Email sign-in isn't set up yet. Please try again later."
        : "We couldn't send the email. Check the address and try again."
      );
    }
    setBusy(false);
  };

  const verify = async (e) => {
    e.preventDefault();
    if (code.replace(/\D/g, "").length !== 6) return setError("Enter the 6-digit code from your email.");
    setError("");
    setBusy(true);
    setFinishing(true); // don't redirect until the profile is saved
    try {
      const u = await submitCode(email, code);
      if (!(await hasProfile(u.uid))) {
        if (name && phone && classYear) await createProfile(u, { name, phone, classYear });
        else {
          await logOut();
          setFinishing(false);
          setMode("join");
          setBusy(false);
          return setError("We couldn't find your account. Please join first.");
        }
      }
      clearPending();
      router.replace("/pick");
    } catch (err) {
      setFinishing(false);
      const c = err?.code;
      setError(
        c === "wrong" ? "That code isn't right. Check it and try again."
        : c === "expired" ? "That code expired. Go back and request a new one."
        : c === "locked" ? "Too many wrong tries. Request a new code."
        : "Something went wrong. Please try again."
      );
    }
    setBusy(false);
  };

  const resend = async () => {
    setError("");
    try { await requestCode(email); setError("A new code is on its way."); }
    catch (err) { setError(err?.code === "too-soon" ? "Please wait 30 seconds before asking for another code." : "We couldn't send a new code. Try again soon."); }
  };

  return (
    <Shell size="wide">
      <div className="flex min-h-[85vh] flex-col justify-center lg:grid lg:min-h-[80vh] lg:grid-cols-2 lg:items-center lg:gap-16">
       <div>
        <div className="mb-8 text-center lg:text-left">
          <div className="text-2xl lg:text-3xl"><Logo /></div>
          <h1 className="mt-6 text-3xl font-extrabold leading-tight text-rose-950 sm:text-4xl lg:text-5xl">
            Like someone on campus but scared to say it?
          </h1>
          <p className="mt-4 text-lg text-rose-800 lg:text-xl">
            Pick them in secret. If they picked you too, it&apos;s a match. If not, they&apos;ll never know.
          </p>
        </div>
        <JoinStat count={count} className="mb-5 justify-center lg:justify-start" />
        <ul className="mt-8 hidden space-y-4 text-stone-600 lg:block">
          {[
            ["Maybe they like you too", "You'll never know unless someone says something. Now neither of you has to."],
            ["You only match if you both pick each other", "It takes two. Nothing happens unless it's mutual."],
            ["No risk, no awkward", "If they didn't pick you, they never find out you picked them."],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-pink-500" />
              <span><b className="text-rose-950">{t}.</b> {d}</span>
            </li>
          ))}
        </ul>
       </div>
       <div className="mx-auto w-full max-w-md lg:max-w-none lg:justify-self-end lg:pl-8">

        {mode === "code" ? (
          <form onSubmit={verify} className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">Enter your code</h2>
            <p className="text-sm text-stone-600">We emailed a 6-digit code to <b>{email.trim().toLowerCase()}</b>. Paste it here to confirm you&apos;re a Lehigh student.</p>
            <input
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="123456"
              className={`${field} text-center text-3xl font-bold tracking-[0.4em]`}
            />
            {error && <p className={`text-sm ${error.startsWith("A new code") ? "text-emerald-700" : "text-red-600"}`}>{error}</p>}
            <button disabled={busy} className={`${btn} w-full`}>{busy ? "Checking…" : "Confirm"}</button>
            <div className="flex justify-between text-sm text-stone-500">
              <button type="button" onClick={resend} className="underline">Send a new code</button>
              <button type="button" onClick={() => { setMode(name ? "join" : "signin"); setError(""); }} className="underline">Use a different email</button>
            </div>
            <p className="text-center text-xs text-stone-400">Can&apos;t find it? Check your spam or junk folder.</p>
          </form>
        ) : mode === "sent" ? (
          <div className={`${card} space-y-3 text-center`}>
            <h2 className="text-lg font-bold">Check your email</h2>
            <p className="text-sm text-stone-600">We sent a sign-in link to <b>{email.trim().toLowerCase()}</b>. Open it on this device to confirm you&apos;re a Lehigh student.</p>
            <p className="text-xs text-stone-500">Can&apos;t find it? Check spam, or wait a minute.</p>
            <button onClick={() => setMode(name ? "join" : "signin")} className="text-sm text-stone-500 underline">Use a different email</button>
          </div>
        ) : (
          <form onSubmit={submit} className={`${card} space-y-3`}>
            <h2 className="text-lg font-bold">{mode === "join" ? "Join LUMATCH" : "Sign in"}</h2>
            {mode === "join" && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" className={field} />}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" className={field} />
            {mode === "join" && (
              <select value={classYear} onChange={(e) => setClassYear(e.target.value)} className={field}>
                <option value="">Class year</option>
                {CLASS_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {mode === "join" && (
              <>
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
              </>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : USE_CODES ? "Email me a code" : "Email me a sign-in link"}</button>
            <button type="button" onClick={() => { setMode(mode === "join" ? "signin" : "join"); setError(""); }} className="w-full text-sm text-stone-500 underline">
              {mode === "join" ? "Already joined? Sign in" : "New here? Join LUMATCH"}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-stone-500">
          <Link href="/terms" className="underline">Terms</Link> · <Link href="/privacy" className="underline">Privacy</Link>
        </p>
       </div>
      </div>
    </Shell>
  );
}
