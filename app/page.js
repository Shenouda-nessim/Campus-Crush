"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Logo, card, btn, field } from "./lib";
import { BRAND } from "./brand";
import {
  USE_CODES, hasProfile, isLehighEmail, requestCode, savePending, sendLink, submitCode, useAuth, useStats,
} from "./firebase";

const icon = "h-6 w-6 text-pink-500";
const Icons = {
  lock: <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  eyeOff: <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3l18 18" /><path d="M10.6 6.1A10.5 10.5 0 0 1 12 6c5 0 8.5 4 9.5 6a12 12 0 0 1-2.6 3.4M6.4 7.5C4.4 8.9 3 10.8 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>,
  heart: <svg viewBox="0 0 24 24" className={icon} fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.2 2.4h3.6C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" /></svg>,
  mail: <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>,
  repeat: <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>,
  users: <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20" /></svg>,
};

const steps = [
  ["1", "Type your crush's name", "Their first and last name, plus their Lehigh email so we find the right person. That's the whole setup."],
  ["2", "We keep it secret", `Nobody sees who you picked. We never tell you whether they're on ${BRAND}, and we never tell them anything.`],
  ["3", "If they type yours too, you match", "Every Friday at 6 PM we check for matches. If you both picked each other, you can swap numbers. If not, no one ever knows."],
];

const secrets = [
  ["eyeOff", "Nobody can see who's on it", `There's no member list and no search. Nobody can look you up to see whether you've joined ${BRAND}.`],
  ["lock", "Nobody sees who you picked", "We only keep a scrambled fingerprint of your crush, never a readable name. Not even we can read a list of who likes whom."],
  ["heart", "No match, no trace", "If they didn't pick you, they never find out you picked them. Nothing changes between you."],
];

const faqs = [
  ["How will I know if my crush is on it?", `You won't, and that's the point. Nobody can see who's on ${BRAND}, so there's no way to check. You just type their name and email. If they've picked you too, you both find out on Friday. If they're not on it yet, your pick waits for them, and if they join later and pick you back, you match.`],
  ["Can anyone tell I'm on it?", "No. There's no list of members and no way to search for someone. You also get the same answer whether or not your crush is on the app, so nobody can use it to check on anyone."],
  ["What if my crush isn't on it yet?", "Save them anyway. If they join later and pick you back, you match. Nothing is sent to them unless you choose to send the anonymous note."],
  ["What happens if we match?", "You both see it on Friday. For 48 hours you can swap numbers, and only if you both agree. Then the match is removed from the app."],
  ["How do I join?", "It's invite only for now. Ask a friend who's already on it for a code, then sign up with your @lehigh.edu email. It takes about a minute."],
  ["Who can join?", `Lehigh students who are 18 or older. ${BRAND} is an independent student project and isn't affiliated with Lehigh University.`],
];

export default function Home() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const stats = useStats();
  const [mode, setMode] = useState("email"); // email | code | sent
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [hasInvite, setHasInvite] = useState(false);

  // An invite link (?invite=CODE) is remembered until the student finishes joining.
  useEffect(() => {
    try {
      const c = new URLSearchParams(window.location.search).get("invite");
      if (c) sessionStorage.setItem("cc_invite", c);
      setHasInvite(!!sessionStorage.getItem("cc_invite"));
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
          <h2 className="text-lg font-bold">Join {BRAND}</h2>
          <p className="text-sm text-stone-600">Enter your Lehigh email. New here or coming back, it&apos;s the same step. We&apos;ll email you a {USE_CODES ? "6-digit code" : "sign-in link"}.</p>
          {hasInvite && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">Your invite is saved. Continue below to join.</p>}
          <input id="email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@lehigh.edu" autoComplete="email" className={field} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Sending…" : "Join"}</button>
          <p className="text-center text-xs text-stone-400">Invite only for now. Lehigh students, 18+.</p>
        </form>
      )}
    </div>
  );

  return (
    <Shell size="wide">
      {/* Top bar */}
      <div className="mb-6 flex items-center justify-between md:mb-10">
        <div className="text-base sm:text-lg"><Logo /></div>
        <a href="#join" onClick={goJoin} className="rounded-full border border-rose-300 bg-white/70 px-4 py-1.5 text-sm font-semibold text-rose-800 hover:bg-white">Join</a>
      </div>

      {/* Hero + quick join */}
      <section className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="text-center lg:text-left">
          <div className="mb-4 flex flex-wrap justify-center gap-2 lg:justify-start">
            {["100% confidential", "Lehigh students only", "Invite only"].map((t) => (
              <span key={t} className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700">{t}</span>
            ))}
          </div>
          <h1 className="text-3xl font-extrabold leading-tight text-rose-950 sm:text-4xl lg:text-5xl">Like someone on campus but scared to say it?</h1>
          <p className="mt-4 text-lg text-rose-800 lg:text-xl">
            Pick them in secret. If they pick you too, it&apos;s a match. If not, <b>nobody ever knows</b>, not your crush, and not anyone else.
          </p>
          <JoinStat stats={stats} className="mt-5 justify-center lg:justify-start" />
        </div>
        <div className="mx-auto w-full max-w-md lg:max-w-none lg:justify-self-end lg:pl-8">{joinBox}</div>
      </section>

      {/* How it works */}
      <section className="mt-16">
        <h2 className="text-center text-2xl font-extrabold text-rose-950 md:text-3xl">How it works</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-stone-600">Type their name. That&apos;s it. There&apos;s nothing to maintain.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map(([n, t, d]) => (
            <div key={n} className={card}>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-950 text-sm font-bold text-white">{n}</span>
              <h3 className="mt-3 text-lg font-bold text-rose-950">{t}</h3>
              <p className="mt-1 text-sm text-stone-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Confidential */}
      <section className="mt-16 rounded-3xl bg-rose-950 px-5 py-10 text-white md:px-10">
        <h2 className="text-center text-2xl font-extrabold md:text-3xl">Totally confidential. Nobody will know.</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-white/70">This is the whole point. Your crush, and everyone else, only ever learns something if you both picked each other.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {secrets.map(([i, t, d]) => (
            <div key={t} className="rounded-2xl bg-white/10 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white">{Icons[i]}</div>
              <h3 className="mt-3 font-bold">{t}</h3>
              <p className="mt-1 text-sm text-white/70">{d}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-xs text-white/50">The one exception is the optional anonymous note below. If you choose to send one, your crush learns that someone connected with them, never who.</p>
      </section>

      {/* No awkward */}
      <section className="mt-16 grid items-center gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-2xl font-extrabold text-rose-950 md:text-3xl">Tell your crush you like them without risking the friendship.</h2>
          <p className="mt-3 text-stone-600">Saying it out loud can change everything, especially with a friend. Here you don&apos;t have to say anything.</p>
        </div>
        <div className={`${card} space-y-3`}>
          <p className="text-sm text-stone-700"><b className="text-emerald-700">They feel the same?</b> You both find out at the same moment, and you can swap numbers right away.</p>
          <p className="text-sm text-stone-700"><b className="text-rose-700">They don&apos;t?</b> They never know you asked. No awkward conversation, and nothing changes between you.</p>
        </div>
      </section>

      {/* Extras */}
      <section className="mt-16 grid gap-4 md:grid-cols-3">
        {[
          ["users", "Not on it yet? Save them anyway", "If your crush joins later and picks you back, you match. Nothing is sent to them unless you choose to."],
          ["mail", "Send an optional anonymous note", `Add their Lehigh email and we can send them one short note: "Someone on ${BRAND} connected with you." It never says who it's from, and they only get it once, whether or not they're on the app.`],
          ["repeat", "Set it and forget it", "Your crush stays chosen every Friday until you turn it off. So the moment they join and pick you, you match. No weekly work."],
        ].map(([i, t, d]) => (
          <div key={t} className={card}>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-50">{Icons[i]}</div>
            <h3 className="mt-3 font-bold text-rose-950">{t}</h3>
            <p className="mt-1 text-sm text-stone-600">{d}</p>
          </div>
        ))}
      </section>

      {/* FAQ */}
      <section className="mx-auto mt-16 max-w-2xl">
        <h2 className="text-center text-2xl font-extrabold text-rose-950 md:text-3xl">Questions</h2>
        <div className="mt-6 space-y-3">
          {faqs.map(([q, a]) => (
            <details key={q} className={`${card} group !p-4`}>
              <summary className="cursor-pointer list-none font-semibold text-rose-950">{q}</summary>
              <p className="mt-2 text-sm text-stone-600">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section className="mt-16 rounded-3xl bg-gradient-to-r from-pink-500 to-rose-600 px-6 py-10 text-center text-white">
        <h2 className="text-2xl font-extrabold md:text-3xl">Ready? It takes about a minute.</h2>
        <p className="mt-2 text-white/80">Type their name. Then it&apos;s our secret.</p>
        <a href="#join" onClick={goJoin} className="mt-5 inline-block rounded-xl bg-white px-8 py-3 font-bold text-rose-700 shadow hover:bg-rose-50">Join {BRAND}</a>
      </section>

      <footer className="mt-10 pb-6 text-center text-xs text-stone-500">
        <p><Link href="/terms" className="underline">Terms</Link> · <Link href="/privacy" className="underline">Privacy</Link></p>
        <p className="mt-2 text-[11px] text-stone-400">{BRAND} is an independent student project, not affiliated with Lehigh University.</p>
      </footer>
    </Shell>
  );
}
