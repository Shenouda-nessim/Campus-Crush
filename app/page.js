"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Logo, card, btn, field } from "./lib";
import { BRAND } from "./brand";
import { EVENT, eventOpen } from "./event/config";
import {
  USE_CODES, hasProfile, isLehighEmail, requestCode, savePending, sendLink, submitCode, useAuth, useStats,
} from "./firebase";

const steps = [
  ["Pick the people you’re interested in", "Type their name, and their Lehigh email if you have it. It can be someone you’re just curious about."],
  ["Get notified instantly", "The moment someone you picked picks you back, you both get a notification. No waiting for a reveal day."],
  ["Match, or nothing", "If you picked each other, you can swap numbers. If not, nobody ever knows."],
  ["Change your mind anytime", `Your picks stay saved until you change them. If someone you picked isn’t on ${BRAND} yet, your pick waits for them, and the day they join and pick you back, you match.`],
];

const privacy = [
  ["Nobody can see who’s on it.", "There’s no member list and no search."],
  ["Nobody sees who you picked.", "We keep only a scrambled fingerprint, never a readable name."],
  ["No match, no trace.", "They never find out you picked them."],
];

const faqs = [
  ["How will I know if someone I’m interested in is on it?", `You won’t, and that’s the point. Nobody can see who’s on ${BRAND}, so there’s no way to check. If they’ve picked you too, you both find out the moment it happens. If they join later and pick you back, you match then.`],
  ["What if they haven’t joined yet?", "Pick them anyway. Your pick stays saved every week until you change it, and nothing is sent to them unless you choose to send an anonymous note."],
  ["What is the anonymous note?", `An optional email to your pick, saying only that someone on ${BRAND} connected with them, plus a short hint if you add one. It never says who. You can send one to any person once.`],
  ["What happens if we match?", "You both get a notification right away. For 48 hours you can swap numbers, and only if you both agree. Then the match is removed."],
  ["Who can join?", `Lehigh students who are 18 or older, verified with an @lehigh.edu email. ${BRAND} is not affiliated with Lehigh University. It’s free.`],
];

export default function Home() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const stats = useStats();
  const [mode, setMode] = useState("email"); // email | code | sent
  const [email, setEmail] = useState("");
  useEffect(() => { try { setEmail(localStorage.getItem("cc_last_email") || ""); } catch {} }, []);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [fromEvent, setFromEvent] = useState(false);

  // A friend’s link (?invite=CODE) is remembered until the student finishes joining.
  useEffect(() => {
    try {
      setFromEvent(new URLSearchParams(window.location.search).get("event") === EVENT.id);
      const c = new URLSearchParams(window.location.search).get("invite");
      if (c) sessionStorage.setItem("cc_invite", c);
    } catch {}
  }, []);

  // Already signed in (this device remembers you): go straight in.
  useEffect(() => {
    if (ready && user && !finishing) router.replace(user.hasProfile ? "/pick" : "/welcome");
  }, [ready, user, finishing, router]);

  const goJoin = (e) => {
    e.preventDefault();
    document.getElementById("join")?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => document.getElementById("email-input")?.focus(), 400);
  };

  const submit = async (e) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!isLehighEmail(clean)) return setError("Please use your @lehigh.edu email.");
    setError("");
    setBusy(true);
    try { localStorage.setItem("cc_last_email", clean); } catch {}
    try {
      if (USE_CODES) {
        await requestCode(clean);
        setCode("");
        setMode("code");
      } else {
        savePending({ email: clean });
        await sendLink(clean);
        setMode("sent");
      }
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

  // New or returning is decided only AFTER the code is checked, so the app never reveals whether an
  // email already has an account before it has been proven to be yours.
  const verify = async (e) => {
    e?.preventDefault?.();
    if (code.replace(/\D/g, "").length !== 6) return setError("Enter the 6-digit code from your email.");
    setError("");
    setBusy(true);
    setFinishing(true);
    try {
      const u = await submitCode(email, code);
      router.replace((await hasProfile(u.uid)) ? "/pick" : "/welcome");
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

  // As soon as all 6 digits are in (typed or pasted), sign in. Less tapping.
  useEffect(() => {
    if (mode === "code" && code.length === 6 && !busy && !finishing) verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, mode]);

  const resend = async () => {
    setError("");
    try { await requestCode(email); setError("A new code is on its way."); }
    catch (err) { setError(err?.code === "too-soon" ? "Please wait 30 seconds before asking for another code." : "We couldn't send a new code. Try again soon."); }
  };

  const joinBox = (
    <div id="join" className="scroll-mt-24">
      {mode === "code" ? (
        <form onSubmit={verify} className={`${card} space-y-3`}>
          <h2 className="text-lg font-bold">Enter your code</h2>
          <p className="text-sm text-stone-600">We emailed a 6-digit code to <b>{email.trim().toLowerCase()}</b>. Paste it here to confirm you&apos;re a Lehigh student.</p>
          <input
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456"
            className={`${field} text-center text-3xl font-bold tracking-[0.4em]`}
          />
          {error && <p className={`text-sm ${error.startsWith("A new code") ? "text-emerald-700" : "text-red-600"}`}>{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Checking…" : "Confirm"}</button>
          <div className="flex justify-between text-sm text-stone-500">
            <button type="button" onClick={resend} className="underline">Send a new code</button>
            <button type="button" onClick={() => { setMode("email"); setError(""); }} className="underline">Use a different email</button>
          </div>
          <p className="text-center text-xs text-stone-400">Can&apos;t find it? Check your spam or junk folder.</p>
        </form>
      ) : mode === "sent" ? (
        <div className={`${card} space-y-3 text-center`}>
          <h2 className="text-lg font-bold">Check your email</h2>
          <p className="text-sm text-stone-600">We sent a sign-in link to <b>{email.trim().toLowerCase()}</b>. Open it on this device to confirm you&apos;re a Lehigh student.</p>
          <p className="text-xs text-stone-500">Can&apos;t find it? Check your spam or junk folder, or wait a minute.</p>
          <button onClick={() => setMode("email")} className="text-sm text-stone-500 underline">Use a different email</button>
        </div>
      ) : (
        <form onSubmit={submit} className={`${card} space-y-3 shadow-lg shadow-rose-200/60`}>
          <h2 className="text-lg font-bold">Get started</h2>
          {fromEvent && eventOpen() && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-900">Sign up below, then tap <b>Enter</b> on your home screen to be in the running for a date with {EVENT.person}.</p>}
          <p className="text-sm text-stone-600">Enter your Lehigh email. New or returning, it’s the same step. We’ll email you a {USE_CODES ? "6-digit code" : "sign-in link"}.</p>
          <input id="email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" autoComplete="email" className={field} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : "Continue"}</button>
          <p className="text-center text-xs text-stone-400">Free. Lehigh students, 18+.</p>
        </form>
      )}
    </div>
  );

  if (user) return <Shell size="wide"><div className="py-24 text-center text-lg"><Logo /></div></Shell>;

  return (
    <Shell size="wide">
      <div className="mb-8 flex items-center justify-between md:mb-12">
        <div className="text-base sm:text-lg"><Logo /></div>
        <a href="#join" onClick={goJoin} className="rounded-full border border-rose-300 bg-white/70 px-4 py-1.5 text-sm font-semibold text-rose-800 hover:bg-white">Sign in</a>
      </div>

      <section className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="text-center lg:text-left">
          <h1 className="text-3xl font-extrabold leading-tight text-rose-950 sm:text-4xl lg:text-5xl">Find out if someone at Lehigh is into you too.</h1>
          <p className="mt-4 text-lg text-stone-600 lg:text-xl">
            Secretly pick someone. If they pick you back, you both find out instantly. If not, <b className="text-rose-950">nobody ever knows</b>.
          </p>
          <p className="mt-3 text-base text-stone-500 lg:text-lg">
            Not on {BRAND} yet? <b className="font-semibold text-rose-700">Send them an anonymous note.</b>
          </p>
          <JoinStat stats={stats} className="mt-5 justify-center lg:justify-start" />
        </div>
        <div className="mx-auto w-full max-w-md lg:max-w-none lg:justify-self-end lg:pl-8">{joinBox}</div>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-extrabold text-rose-950 md:text-3xl">How it works</h2>
        <ol className="mt-6 divide-y divide-rose-200 border-y border-rose-200">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-4 py-5">
              <span className="font-mono text-sm font-bold text-rose-600">0{i + 1}</span>
              <div>
                <h3 className="font-bold text-rose-950">{t}</h3>
                <p className="mt-1 text-stone-600">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-extrabold text-rose-950 md:text-3xl">Let them know someone’s interested</h2>
        <p className="mt-3 text-stone-600">Not sure they’re on {BRAND}? Add their Lehigh email when you pick them, and we’ll send them a short anonymous note. They’ll never know it’s you.</p>
        <div className="mt-5 rounded-2xl border border-rose-200 bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-rose-600">What they receive</p>
          <p className="mt-2 font-semibold text-rose-950">Someone on {BRAND} connected with you</p>
          <p className="mt-1 text-sm text-stone-600">We can’t tell you who, and nobody ever will unless you both pick each other.</p>
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-rose-950">
            <span className="block text-[11px] font-bold uppercase tracking-widest text-stone-500">Their hint (optional)</span>
            “We have the same 9am class”
          </p>
        </div>
        <p className="mt-3 text-sm text-stone-500">You can add a short hint if you like. Every note has an unsubscribe link, and it never says who sent it.</p>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-extrabold text-rose-950 md:text-3xl">Private by design</h2>
        <ul className="mt-6 space-y-3">
          {privacy.map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <svg viewBox="0 0 24 24" className="mt-1 h-5 w-5 shrink-0 text-rose-600" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              <p className="text-stone-600"><b className="text-rose-950">{t}</b> {d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-2xl font-extrabold text-rose-950 md:text-3xl">Questions</h2>
        <div className="mt-4 divide-y divide-rose-200 border-y border-rose-200">
          {faqs.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="cursor-pointer list-none font-semibold text-rose-950">{q}</summary>
              <p className="mt-2 text-stone-600">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="mt-20 border-t border-rose-200 pt-6 pb-6 text-center text-xs text-stone-500">
        <p><Link href="/terms" className="underline">Terms</Link> · <Link href="/privacy" className="underline">Privacy</Link></p>
        <p className="mt-2">Contact: <a href="mailto:campuscrushhhh@gmail.com" className="underline">campuscrushhhh@gmail.com</a></p>
        <p className="mt-2 text-[11px] text-stone-400">{BRAND} is not affiliated with Lehigh University.</p>
      </footer>
    </Shell>
  );
}
