"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, Seal, card, btn, field } from "./lib";
import { BRAND, OLD_BRAND, TAGLINE } from "./brand";
import { EVENT, eventOpen } from "./event/config";
import {
  USE_CODES, hasProfile, isCollegeEmail, requestCode, savePending, sendLink, submitCode, useAuth,
} from "./firebase";

const scenes = [
  ["You’ve been talking more and more lately.", "Add their name. That’s it. If they start feeling it too, they’ll add yours."],
  ["You’d never say it out loud.", "Add them anyway. Nobody knows unless it’s mutual."],
  ["You want them to know someone’s interested.", "Let them hear it anonymously: “Someone at your school thinks you’re really funny.” They’ll never know it’s you."],
];

const privacy = [
  ["No member list.", "There’s no directory and no browsing of who is on it."],
  ["Nobody sees who you picked.", "The names you type are stored encrypted and shown only to you."],
  ["Never told who.", "If it isn’t mutual, they only hear that someone picked them, never who."],
];

const faqs = [
  ["How will I know if someone I’m interested in is on it?", `You won’t be told, and that’s the point. There’s no member list to look through, and nothing on screen changes depending on whether they’ve joined. If they’ve picked you too, you both find out the moment it happens. If they join later and pick you back, you match then.`],
  ["What if they haven’t joined yet?", "Pick them anyway. Your pick stays saved until you change it. If you add their school email, we’ll send them an anonymous note by email. If you don’t, nothing is sent."],
  ["What is the anonymous note?", `A short message made from a set phrase you choose, like “Someone at your school thinks you’re really funny.” If they’re on ${BRAND}, they get it as an alert in the app. If they’re not, and you gave their school email, they get it by email. It never says who. You can turn it off for any pick with “Don’t notify them”, and people can switch off appearance phrases in their settings.`],
  ["What happens if we match?", "You both get a notification right away. For 48 hours you can each choose what to share, like a phone number, Instagram or Snapchat, and it's only shown once you both share. Then the match is removed."],
  ["Who can join?", `College students who are 18 or older, verified with a school (.edu) email. Each school is its own private group, so you only ever see and match with people at your own school. ${BRAND} is not affiliated with any college or university. It’s free.`],
];

export default function Home() {
  const router = useRouter();
  const { user, ready } = useAuth();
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
    if (!isCollegeEmail(clean)) return setError("Sign in with your college email.");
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
          <h2 className="text-2xl">Enter your code</h2>
          <p className="text-sm text-stone-600">We emailed a 6-digit code to <b>{email.trim().toLowerCase()}</b>. Paste it here to confirm it&apos;s your school email.</p>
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
          <h2 className="text-2xl">Check your email</h2>
          <p className="text-sm text-stone-600">We sent a sign-in link to <b>{email.trim().toLowerCase()}</b>. Open it on this device to confirm it&apos;s your school email.</p>
          <p className="text-xs text-stone-500">Can&apos;t find it? Check your spam or junk folder, or wait a minute.</p>
          <button onClick={() => setMode("email")} className="text-sm text-stone-500 underline">Use a different email</button>
        </div>
      ) : (
        <form onSubmit={submit} className={`${card} space-y-3 `}>
          <h2 className="text-2xl">Get started</h2>
          {fromEvent && eventOpen() && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-900">Sign up below, then tap <b>Enter</b> on your home screen to be in the running for a date with {EVENT.person}.</p>}
          <p className="text-sm text-stone-600">Enter your college email. New or returning, it’s the same step. We’ll email you a {USE_CODES ? "6-digit code" : "sign-in link"}.</p>
          <input id="email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" autoComplete="email" className={field} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : "Continue"}</button>
          <p className="text-center text-xs text-stone-400">Free. College students, 18+.</p>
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
          <div className="relative mx-auto mb-8 grid h-40 max-w-xs place-items-center border border-rose-200 bg-white shadow-[0_14px_26px_-18px_rgba(22,20,28,0.5)] lg:mx-0" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><polyline points="0,0 50,58 100,0" fill="none" stroke="#d8d4cb" strokeWidth="1" vectorEffect="non-scaling-stroke" /></svg>
            <Seal className="relative h-20 w-20 text-pink-500 drop-shadow-lg" />
          </div>
          <h1 className="text-4xl leading-[1.05] text-rose-950 sm:text-5xl lg:text-6xl">{TAGLINE}</h1>
          <p className="mt-4 text-lg text-stone-600 lg:text-xl">
            Secretly pick someone at your school. If they pick you back, you both find out. If not, <b className="text-rose-950">nobody ever knows</b>.
          </p>
          <p className="mt-3 text-base text-stone-500 lg:text-lg">
            Let them know someone’s interested, <b className="font-semibold text-rose-950">without saying who</b>.
          </p>
        </div>
        <div className="mx-auto w-full max-w-md lg:max-w-none lg:justify-self-end lg:pl-8">{joinBox}</div>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-3xl text-rose-950 md:text-4xl">Sound familiar?</h2>
        <div className="mt-6 divide-y divide-rose-200 border-y border-rose-200">
          {scenes.map(([line, d]) => (
            <div key={line} className="py-6">
              <p className="font-serif text-2xl text-rose-950 md:text-3xl">{line}</p>
              <p className="mt-2 text-lg text-stone-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-3xl text-rose-950 md:text-4xl">Let them know someone’s interested</h2>
        <p className="mt-3 text-stone-600">When you pick someone, choose how they hear about it: “interesting”, “really funny”, “so kind” and a few more. We reach them either way: in the app if they’re on {BRAND}, by email if they’re not and you added their school email. They’ll never know it’s you.</p>
        <div className="mt-5 border border-rose-200 bg-white p-5">
          <p className="label">What they receive</p>
          <p className="mt-3 font-serif text-3xl leading-tight text-rose-950">Someone at your school thinks you’re really funny.</p>
          <p className="mt-2 text-sm text-stone-600">We can’t tell you who, and nobody ever will unless you both pick each other.</p>
        </div>
        <p className="mt-3 text-sm text-stone-500">Set phrases only, so a note is always kind. Every email has a one-click “never email me again”, and it never says who sent it.</p>
      </section>

      <div className="mt-12 text-center">
        <a href="#join" onClick={goJoin} className={`${btn} inline-block px-8`}>Get started</a>
      </div>

      <section className="mx-auto mt-20 max-w-3xl">
        <h2 className="text-3xl text-rose-950 md:text-4xl">Private by design</h2>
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
        <h2 className="text-3xl text-rose-950 md:text-4xl">Questions</h2>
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
        <p className="mt-2 text-[11px] text-stone-400">{BRAND} (formerly {OLD_BRAND}) is not affiliated with any college or university.</p>
      </footer>
    </Shell>
  );
}
