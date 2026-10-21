"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { JoinStat, Shell, Header, card, btn, ghost, field } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import { BRAND } from "../brand";
import { lastReveal, nextReveal } from "../schedule";
import { disablePush, enablePush, pushState } from "../push";
import { crushStatus, getInvites, isLehighEmail, openReveal, saveCrush, setRecurring, turnOffCrush, useAuth, useStats } from "../firebase";

const pad = (n) => String(n).padStart(2, "0");
const fmt = (ms) => new Date(ms).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
const LABEL = "cc_label";
const seenKey = (t) => `cc_seen_${t}`;
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Clock({ ms }) {
  const left = Math.max(0, ms);
  const parts = [
    ["days", Math.floor(left / 864e5)],
    ["hours", Math.floor((left % 864e5) / 36e5)],
    ["min", Math.floor((left % 36e5) / 6e4)],
    ["sec", Math.floor((left % 6e4) / 1e3)],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {parts.map(([label, v]) => (
        <div key={label} className="rounded-xl bg-rose-950 py-3 text-white">
          <div className="font-mono text-2xl font-bold tabular-nums">{pad(v)}</div>
          <div className="text-[10px] uppercase tracking-widest text-white/60">{label}</div>
        </div>
      ))}
    </div>
  );
}

// A simple on/off switch.
function Switch({ on, onChange, label, hint }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="flex w-full items-start gap-3 rounded-xl border border-rose-200 bg-white p-3 text-left" aria-pressed={on}>
      <span className={`mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${on ? "bg-pink-500" : "bg-stone-300"}`}>
        <span className={`h-5 w-5 rounded-full bg-white shadow transition ${on ? "translate-x-5" : ""}`} />
      </span>
      <span className="text-sm">
        <span className="block font-semibold text-rose-950">{label}</span>
        <span className="block text-xs text-stone-500">{hint}</span>
      </span>
    </button>
  );
}

// Turn on phone/computer notifications for the Friday reveal.
function PushCard() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { pushState().then(setState).catch(() => setState("unavailable")); }, []);
  if (!state || state === "unavailable") return null;

  const toggle = async () => {
    setBusy(true); setMsg("");
    try {
      if (state === "on") { await disablePush(); setState("off"); }
      else { await enablePush(); setState("on"); setMsg("Done. We'll notify you when your reveal is ready."); }
    } catch (e) {
      if (e?.code === "denied") { setState("blocked"); } else setMsg("We couldn't turn that on. Please try again.");
    }
    setBusy(false);
  };

  return (
    <section className={card}>
      <h2 className="font-bold">Reveal notifications</h2>
      {state === "ios-install" && (
        <p className="mt-1 text-sm text-stone-600">To get a notification on iPhone, first add {BRAND} to your home screen: tap the Share button in Safari, then <b>Add to Home Screen</b>, and open it from there.</p>
      )}
      {state === "blocked" && <p className="mt-1 text-sm text-stone-600">Notifications are blocked for this site. Turn them back on in your browser or phone settings, then come back here.</p>}
      {(state === "on" || state === "off") && (
        <>
          <p className="mb-3 mt-1 text-sm text-stone-600">Get a notification on this device when your Friday reveal is ready. It never says what the result is.</p>
          <button onClick={toggle} disabled={busy} className={state === "on" ? ghost : `${btn} w-full`}>
            {busy ? "…" : state === "on" ? "Turn notifications off" : "Turn on notifications"}
          </button>
        </>
      )}
      {msg && <p className="mt-2 text-sm text-emerald-700">{msg}</p>}
    </section>
  );
}

function Invites() {
  const [codes, setCodes] = useState(null);
  const [copied, setCopied] = useState("");
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  useEffect(() => { getInvites().then((r) => setCodes(r.codes)).catch(() => setCodes([])); }, []);
  if (!codes || codes.length === 0) return null;

  const link = (code) => `${window.location.origin}/?invite=${code}`;
  const message = (code) => `I'm on ${BRAND}. It's private and invite only for Lehigh students. Here's my invite: ${link(code)}`;

  // Opens the phone's share sheet (Messages, WhatsApp, Instagram...) with the invite ready to send.
  const share = async (code) => {
    try { await navigator.share({ title: BRAND, text: message(code) }); } catch {}
  };
  // Copy as many times as you like; the "Copied" label resets after a moment.
  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(message(code));
      setCopied(code);
      setTimeout(() => setCopied((c) => (c === code ? "" : c)), 2000);
    } catch {}
  };
  const open = codes.filter((c) => !c.used);

  return (
    <section className={card}>
      <h2 className="font-bold">Invite friends</h2>
      <p className="mt-1 text-sm text-stone-600">{BRAND} is invite only. Send a friend one of your codes. When they sign up with it, it's used up, and you can see which are still open. The more people you know are on it, the better your odds.</p>
      {open.length > 0 && canShare && (
        <button onClick={() => share(open[0].code)} className={`${btn} mt-3 w-full`}>Invite a friend</button>
      )}
      <ul className="mt-3 space-y-2">
        {codes.map((c) => (
          <li key={c.code} className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2">
            <span className={`font-mono text-sm tracking-widest ${c.used ? "text-stone-400 line-through" : "text-rose-950"}`}>{c.code}</span>
            {c.used ? <span className="text-xs text-stone-400">used</span> : (
              <span className="flex items-center gap-3 text-xs font-semibold text-rose-600">
                {canShare && <button onClick={() => share(c.code)} className="underline">Share</button>}
                <button onClick={() => copy(c.code)} className="underline">{copied === c.code ? "Copied ✓" : "Copy"}</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-stone-400">Your friend taps the link, signs up with their Lehigh email, and the code fills in by itself.</p>
    </section>
  );
}

function CrushForm({ onSaved, onCancel }) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState(false);
  const [recurring, setRec] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const validEmail = isLehighEmail(email);

  const submit = async (e) => {
    e.preventDefault();
    if (!first.trim() || !last.trim()) return setError("Enter their first and last name.");
    if (email.trim() && !validEmail) return setError("Use their @lehigh.edu email, or leave it blank.");
    setError("");
    setBusy(true);
    try {
      const r = await saveCrush({ first: first.trim(), last: last.trim(), email: email.trim().toLowerCase(), note: note && validEmail, recurring });
      write(LABEL, `${first.trim()} ${last.trim()}`);
      const msg =
        r.note === "limit-week" ? "Your crush is saved. You can send one anonymous note a week, so this one wasn't sent."
        : r.note === "limit-total" ? "Your crush is saved. You've used all your anonymous notes for now."
        : r.note === "not-configured" || r.note === "send-failed" ? "Your crush is saved. The anonymous note couldn't be sent right now."
        : note ? "Your crush is saved. If they haven't had a note before, they'll get yours." : "Your crush is saved.";
      onSaved(msg, recurring);
    } catch (err) {
      const c = err?.code;
      setError(
        c === "not-yourself" ? "That's your own email."
        : c === "bad-name" ? "Enter their real first and last name."
        : c === "bad-email" ? "Use their @lehigh.edu email, or leave it blank."
        : c === "too-many" ? "That's a lot of changes today. Try again tomorrow."
        : "Something went wrong. Please try again."
      );
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className={`${card} space-y-3`}>
      <h2 className="text-lg font-bold">Who&apos;s your crush?</h2>
      <p className="text-sm text-stone-600">Only you will ever see this. We won&apos;t tell you whether they&apos;re on {BRAND}, and we won&apos;t tell them anything unless you both pick each other.</p>
      <div className="grid grid-cols-2 gap-2">
        <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name" autoComplete="off" className={field} />
        <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name" autoComplete="off" className={field} />
      </div>
      <div>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their Lehigh email (recommended)" autoComplete="off" className={field} />
        <p className="mt-1 text-xs text-stone-500">It makes sure we find the right person. We only keep a scrambled fingerprint of it.</p>
      </div>
      <Switch
        on={recurring}
        onChange={setRec}
        label="Keep this crush every week"
        hint={recurring ? "On: they stay your crush each Friday until you change or turn it off, so if they join later and pick you, you match." : "Off: this crush only counts for the next Friday reveal."}
      />
      <label className={`flex items-start gap-2 text-sm ${validEmail ? "text-stone-700" : "text-stone-400"}`}>
        <input type="checkbox" checked={note && validEmail} disabled={!validEmail} onChange={(e) => setNote(e.target.checked)} className="mt-1 accent-rose-600" />
        <span>
          Also send them an anonymous note that someone on {BRAND} connected with them.
          <span className="block text-xs text-stone-500">One short email, ever. It never says who it&apos;s from.</span>
        </span>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={`${btn} w-full`}>{busy ? "Saving…" : "Save my crush"}</button>
      {onCancel && <button type="button" onClick={onCancel} className={ghost}>Cancel</button>}
    </form>
  );
}

export default function Pick() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const stats = useStats();
  const now = useNow();
  const [status, setStatus] = useState(undefined);   // { active, recurring, eligible }
  const [reveal, setReveal] = useState(null);        // { matched, eligible }
  const [editing, setEditing] = useState(false);
  const [info, setInfo] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);        // match | none
  const [, bump] = useState(0);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  useEffect(() => {
    if (!user?.hasProfile) return;
    let live = true;
    Promise.all([crushStatus(), openReveal()])
      .then(([s, r]) => { if (live) { setStatus(s); setReveal(r); } })
      .catch(() => { if (live) setStatus({ active: false, recurring: true, eligible: false }); });
    return () => { live = false; };
  }, [user]);

  const T = lastReveal(now);
  const label = read(LABEL);
  const seen = read(seenKey(T));

  const openNow = () => {
    setChecking(true);
    setTimeout(async () => {
      let matched = false;
      try { matched = (await openReveal()).matched; } catch {}
      write(seenKey(T), matched ? "match" : "none");
      setResult(matched ? "match" : "none");
      setChecking(false);
      bump((n) => n + 1);
      if (matched) setTimeout(() => router.push("/match"), 2500);
    }, 2800);
  };

  const turnOff = async () => {
    try { await turnOffCrush(); setStatus({ active: false, recurring: true, eligible: false }); setInfo("Your crush is turned off."); } catch {}
  };

  const toggleRecurring = async (value) => {
    setStatus((s) => ({ ...s, recurring: value }));
    try { await setRecurring(value); } catch { setStatus((s) => ({ ...s, recurring: !value })); }
  };

  if (!ready || !user?.hasProfile || status === undefined) return null;

  const readyToOpen = reveal?.eligible && !seen && !result && !checking;
  const hasMatch = !!reveal?.matched;
  let top = null;
  if (checking) {
    top = (
      <div className={`${card} pop-in py-10 text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">Reveal</div>
        <h2 className="mt-2 animate-pulse text-2xl font-bold">Checking…</h2>
        <div className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-rose-100"><div className="fill-bar h-full bg-pink-500" /></div>
      </div>
    );
  } else if (result === "match") {
    top = (
      <div className={`${card} pop-in text-center`}>
        <h2 className="text-3xl font-extrabold text-rose-600">It&apos;s a match!</h2>
        <p className="mt-1 text-stone-600">You both picked each other.</p>
        <button onClick={() => router.push("/match")} className={`${btn} mt-4`}>See your match →</button>
      </div>
    );
  } else if (readyToOpen) {
    top = (
      <div className={`${card} pop-in py-8 text-center`}>
        <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">Your reveal is ready</div>
        <h2 className="mt-2 text-xl font-bold">Find out if it&apos;s mutual</h2>
        <p className="mt-1 text-sm text-stone-600">Only you will see the result.</p>
        <button onClick={openNow} className={`${btn} mt-5`}>Open my result</button>
      </div>
    );
  } else if (hasMatch) {
    top = (
      <div className={`${card} pop-in text-center`}>
        <h2 className="text-xl font-bold text-rose-600">You have a match</h2>
        <p className="mt-1 text-sm text-stone-600">It&apos;s open for a limited time.</p>
        <button onClick={() => router.push("/match")} className={`${btn} mt-3`}>See your match →</button>
      </div>
    );
  } else if (result === "none" || (seen === "none" && status.active)) {
    top = (
      <div className={`${card} pop-in text-center`}>
        <h2 className="text-xl font-bold">No match this week.</h2>
        <p className="mt-1 text-rose-800">Nobody ever knows who you picked.</p>
        <p className="mt-2 text-sm text-stone-500">{status.active && status.recurring ? "Your crush stays saved, so you're still in the running next Friday." : "Save a crush again whenever you like."}</p>
      </div>
    );
  }

  return (
    <Shell>
      <Header />
      <JoinStat stats={stats} className="mb-4" />
      <div className="space-y-4">
        {top}

        {status.active && !editing ? (
          <section className={`${card} text-center`}>
            <div className="text-xs uppercase tracking-widest text-stone-500">Your crush</div>
            <h2 className="mt-1 text-xl font-bold">{label || "Saved"}</h2>
            <p className="mt-2 rounded-xl bg-pink-50 p-3 text-sm text-rose-800">Only you know. Nobody else can see who you picked, or that you&apos;re on {BRAND}.</p>
            {info && <p className="mt-2 text-sm text-emerald-700">{info}</p>}
            <div className="mt-3 text-left">
              <Switch
                on={status.recurring}
                onChange={toggleRecurring}
                label="Keep this crush every week"
                hint={status.recurring ? "On: stays your crush each Friday until you change it or turn it off." : "Off: this crush ends after the next reveal."}
              />
            </div>
            <p className="mt-4 text-xs uppercase tracking-widest text-stone-500">Next reveal</p>
            <p className="mb-2 text-sm text-stone-600">{fmt(nextReveal(now))}</p>
            <Clock ms={nextReveal(now) - now} />
            <div className="mt-4 flex gap-2">
              <button onClick={() => { setEditing(true); setInfo(""); }} className={ghost}>Change crush</button>
              <button onClick={turnOff} className={ghost}>Turn off</button>
            </div>
          </section>
        ) : (
          <>
            {info && !editing && <p className="rounded-xl bg-white p-3 text-center text-sm text-stone-600">{info}</p>}
            <CrushForm
              onSaved={(msg, rec) => { setInfo(msg); setEditing(false); setStatus({ active: true, recurring: rec, eligible: false }); }}
              onCancel={status.active ? () => setEditing(false) : null}
            />
          </>
        )}

        <PushCard />
        <Invites />
      </div>
      <p className="mt-6 text-center text-xs text-stone-400">Reveals are every Friday at 6 PM.</p>
      <DeleteAccount />
    </Shell>
  );
}
