"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, Seal, card, btn, field } from "../lib";
import { EventBanner } from "../event/EventBanner";
import { BRAND } from "../brand";
import { disablePush, enablePush, pushState } from "../push";
import { HINT_QUESTIONS } from "../hintQuestions";
import { DEFAULT_PHRASE, PHRASES, phraseSentence } from "../phrases";
import { addPick, blockAsker, blockHinter, declineHint, getHints, getInvites, getMatch, hideHint, isCollegeEmail, labelPick, listBlocks, listPicks, removePick, reportHint, requestHint, resumePick, sendHint, setPickHint, unblockUser, useAuth } from "../firebase";

const LABELS = "cc_labels";
const ASKED = "cc_push_asked";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const labels = () => { try { return JSON.parse(read(LABELS) || "{}"); } catch { return {}; } };

// The message friends receive: short, college-only, with the link right after.
const INVITE_TEXT = "College students only. Join:";

const ico = { className: "h-5 w-5", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true };
const BellIcon = ({ off }) => (
  <svg {...ico}><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2 2 0 0 0 4 0" />{off && <path d="M4 4l16 16" />}</svg>
);
const GearIcon = () => (
  <svg {...ico}><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /></svg>
);
const ShareIcon = () => (
  <svg {...ico}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M19 8v6M16 11h6" /></svg>
);

function IconButton({ label, onClick, children, dot }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="relative flex h-9 w-9 items-center justify-center rounded-full border border-rose-300 bg-white/60 text-rose-800 hover:bg-white">
      {children}
      {dot && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />}
    </button>
  );
}

function Toast({ text }) {
  if (!text) return null;
  return <div role="status" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-xl bg-rose-950 px-4 py-3 text-center text-sm text-white shadow-lg">{text}</div>;
}

function useToast() {
  const [text, setText] = useState("");
  const show = useCallback((t, ms = 3500) => { setText(t); setTimeout(() => setText(""), ms); }, []);
  return [text, show];
}

// Notifications: asks nicely after your first pick, and the bell in the header turns them on or off any time.
function usePush(show, uid) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  // Wait until we know who is signed in, or the check can't reach the server and wrongly shows notifications as off.
  useEffect(() => { if (uid) pushState().then(setState).catch(() => setState("unavailable")); }, [uid]);

  const turnOn = async () => {
    setBusy(true);
    try { await enablePush(); setState("on"); show("Notifications on. We'll tell you when someone picks you or you match."); }
    catch (e) {
      if (e?.code === "denied") setState("blocked");
      show(e?.code === "denied" ? "Notifications are blocked. Turn them on in your browser or phone settings." : "We couldn't turn that on. Please try again.");
    }
    setBusy(false);
  };
  const toggle = async () => {
    if (!state || state === "unavailable") return show("This browser can't show notifications.");
    if (state === "ios-install") return show("On iPhone: tap Share, then Add to Home Screen, and open the app from there to get notifications.", 7000);
    if (state === "blocked") return show("Notifications are blocked. Turn them on in your browser or phone settings.", 6000);
    if (state === "on") { await disablePush(); setState("off"); show("Notifications off."); }
    else await turnOn();
  };
  return { state, busy, toggle, turnOn };
}

function useInvite(show) {
  const [inv, setInv] = useState(null);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  useEffect(() => { getInvites().then(setInv).catch(() => setInv(null)); }, []);
  const link = inv ? `${window.location.origin}/?invite=${inv.code}` : "";
  // On a phone this opens the share sheet (Messages, WhatsApp, Instagram...); on a computer it copies the message.
  const invite = async () => {
    if (!inv) return;
    if (canShare) { try { await navigator.share({ title: BRAND, text: INVITE_TEXT, url: link }); } catch {} return; }
    try { await navigator.clipboard.writeText(`${INVITE_TEXT} ${link}`); show("Invite link copied. Paste it to your friends."); } catch { show(link, 8000); }
  };
  return { inv, invite };
}

// Only appears if you have blocked someone. Lets you undo it without cluttering the home screen.
function Blocked({ show }) {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { listBlocks().then((r) => setList(r.blocks)).catch(() => {}); }, []);
  if (!list.length) return null;
  const undo = async (b) => {
    try { await unblockUser(b.id); setList((l) => l.filter((x) => x.id !== b.id)); show(`Unblocked ${b.name}. You could match again if you both pick each other.`, 5000); }
    catch { show("Something went wrong. Please try again."); }
  };
  return (
    <div className="mt-6 text-center text-xs text-stone-500">
      <button onClick={() => setOpen(!open)} className="underline">Blocked people ({list.length})</button>
      {open && (
        <ul className="mx-auto mt-2 max-w-xs divide-y divide-rose-100 rounded-xl border border-rose-200 bg-white text-left text-sm">
          {list.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="truncate text-rose-950">{b.name}</span>
              <button onClick={() => undo(b)} className="shrink-0 text-xs font-semibold text-rose-700 underline">Unblock</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SEAL_KEY = "#fffefb";
const rowTag = (p, matched) => (p.paused ? (matched ? "On hold while you're matched." : "On hold since your match.") : p.phrase ? `Note sent · ${p.phrase}` : "Sealed");

// One pick on the home screen: seal, name, and what was sent. Tap it for the details.
function PickRow({ pick, label, matched, onOpen }) {
  return (
    <li>
      <button onClick={() => onOpen(pick.id)} className="flex w-full items-center gap-3 py-3.5 text-left">
        <Seal className={`h-7 w-7 shrink-0 ${pick.paused ? "text-rose-400" : "text-pink-500"}`} keyColor={SEAL_KEY} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-rose-950">{label || "Saved pick"}</span>
          <span className={`block text-xs ${pick.phrase && !pick.paused ? "font-semibold text-pink-500" : "text-stone-500"}`}>{rowTag(pick, matched)}</span>
        </span>
        <span className="text-lg text-stone-400" aria-hidden="true">›</span>
      </button>
    </li>
  );
}

// The detail screen for one pick: what was sent, the hint, and Remove. The hint lives here, not in the add flow.
function PickDetail({ pick, label, matched, busy, onBack, onRemove, onResume, onName, onHint }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [hint, setHint] = useState(pick.hint || "");
  useEffect(() => { setHint(pick.hint || ""); }, [pick.hint]);
  const saveName = (e) => { e.preventDefault(); if (name.trim()) onName(pick.id, name.trim()); setNaming(false); };
  const [hs, setHs] = useState("idle");   // idle | saving | saved | error
  const saveHint = async (e) => {
    e.preventDefault();
    document.activeElement?.blur?.();   // puts the phone keyboard away so the result is visible
    setHs("saving");
    setHs((await onHint(pick.id, hint.trim())) ? "saved" : "error");
  };
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="text-sm font-semibold text-stone-500 hover:text-rose-950">‹ Your picks</button>
      <section className={card}>
        <div className="flex items-center gap-4">
          <Seal className={`h-12 w-12 shrink-0 ${pick.paused ? "text-rose-400" : "text-pink-500"}`} keyColor={SEAL_KEY} />
          <div className="min-w-0">
            {naming ? (
              <form onSubmit={saveName} className="flex items-center gap-2">
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Their name" aria-label="Their name" className="w-full rounded-lg border border-rose-200 px-2 py-1 text-sm outline-none focus:border-rose-950" />
                <button className="shrink-0 text-xs font-semibold text-rose-700 underline">Save</button>
              </form>
            ) : (
              <h1 className="truncate text-2xl">{label || "Saved pick"}{!label && <button onClick={() => { setName(""); setNaming(true); }} className="ml-2 font-sans text-xs text-stone-500 underline">Add name</button>}</h1>
            )}
            <p className="text-sm text-stone-500">{pick.paused ? rowTag(pick, matched) : "Sealed. If they pick you too, you'll both know right away."}</p>
          </div>
        </div>

        <p className="label mt-6">Phrase sent</p>
        <p className="mt-1 text-rose-950">{pick.phrase ? phraseSentence(pick.phrase) : "No note was sent."}</p>

        <form onSubmit={saveHint} className="mt-6">
          <label htmlFor="pick-hint" className="label">Hint</label>
          <textarea
            id="pick-hint" value={hint} onChange={(e) => { setHint(e.target.value.slice(0, 140)); setHs("idle"); }} rows={2} maxLength={140}
            placeholder="Add a hint, like “we have the same 9am class”" className={`${field} mt-1 resize-none text-sm`}
          />
          <p className="mt-1 text-xs text-stone-500">{hint.length}/140. If they&apos;re on {BRAND}, they&apos;ll see it. No links or contact info. They never learn who you are.</p>
          <button disabled={busy || hs === "saving" || hs === "saved" || hint.trim() === (pick.hint || "")} className={`${btn} mt-3 w-full`}>
            {hs === "saving" ? "Saving…" : hs === "saved" ? (hint.trim() ? "✓ Saved" : "✓ Hint removed") : pick.hint ? "Save hint" : "Add a hint"}
          </button>
          <p role="status" aria-live="polite" className={`mt-2 min-h-5 text-center text-sm font-semibold ${hs === "error" ? "text-pink-500" : "text-rose-950"}`}>
            {hs === "saved" ? (hint.trim() ? "Hint saved. They won't know it's you." : "Your hint was removed.") : hs === "error" ? "That didn't save. Check it has no links or contact info, then try again." : ""}
          </p>
        </form>
      </section>
      <div className="flex items-center justify-center gap-6 text-sm font-semibold">
        {pick.paused && !matched && <button onClick={() => onResume(pick.id)} disabled={busy} className="text-rose-950 underline">Add back</button>}
        <button onClick={() => onRemove(pick.id)} disabled={busy} className="text-pink-500 underline">Remove</button>
      </div>
    </div>
  );
}

const ADD_ERRORS = {
  "not-yourself": "That's your own email.",
  "bad-name": "Enter their real first and last name.",
  "bad-email": "Use their school email, or leave it blank.",
  "other-school": "You can only add people at your own school.",
  "bad-hint": "Hints can't include links, emails or phone numbers, and must be 140 characters or less.",
  matched: "You're matched right now. You can add picks when the match ends.",
  full: "You already have 5 picks. Remove one first.",
  "limit-week": "You've added 7 people this week. Try again in a few days.",
  "too-many": "That's a lot of changes today. Try again tomorrow.",
};

// "+ Add someone": a bottom sheet with two small steps, so each screen asks for one thing. Every outcome ends on the same
// confirmation, and nothing here ever says whether the person is on the app.
function AddSheet({ onClose, onAdded }) {
  const [step, setStep] = useState(1);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [phrase, setPhrase] = useState(DEFAULT_PHRASE);
  const [notify, setNotify] = useState(true);
  const [email, setEmail] = useState("");
  const [tip, setTip] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);   // the add result, once sealed
  const box = useRef(null);

  // Keyboard: focus moves into the sheet on every step, Escape closes it, and Tab stays inside.
  // On a phone, focusing a text box opens the keyboard over the sheet, so there we focus the sheet itself and let them tap a field.
  useEffect(() => {
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    if (fine) box.current?.querySelector("input, button[data-first]")?.focus();
    else box.current?.focus({ preventScroll: true });
  }, [step, done]);
  // When the keyboard is up, lift the sheet so it sits just above it instead of behind it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const lift = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      if (box.current) { box.current.style.bottom = `${lift}px`; box.current.style.maxHeight = `${Math.min(vv.height * 0.96, window.innerHeight * 0.92)}px`; }
    };
    fit();
    vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { if (done) onAdded(done); else onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll("button:not([disabled]), input, a[href]")];
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [done, onAdded, onClose]);
  // After the stamp, back to Home.
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => onAdded(done), 2000);
    return () => clearTimeout(t);
  }, [done, onAdded]);

  const next1 = (e) => {
    e.preventDefault();
    if (!first.trim() || !last.trim()) return setError("Enter their first and last name.");
    setError(""); setStep(2);
  };
  const seal = async () => {
    const mail = notify && showEmail ? email.trim().toLowerCase() : "";
    if (mail && !isCollegeEmail(mail)) return setError("Use their school email, or leave it blank.");
    setError(""); setBusy(true);
    try {
      const r = await addPick({ first: first.trim(), last: last.trim(), email: mail, phrase: notify ? phrase : null });
      const map = labels(); map[r.id] = `${first.trim()} ${last.trim()}`; write(LABELS, JSON.stringify(map));
      setDone(r);
    } catch (err) {
      const c = err?.code;
      setError(ADD_ERRORS[c] || "Something went wrong. Please try again.");
      if (c === "bad-name") setStep(1);
    }
    setBusy(false);
  };

  const back = () => { setError(""); setStep((s) => Math.max(1, s - 1)); };
  const sheet = "sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[92vh] w-full max-w-md flex-col overflow-y-auto rounded-t-3xl bg-rose-100 px-5 pb-6 pt-3 shadow-[0_-16px_40px_-12px_rgba(0,0,0,0.35)] md:static md:rounded-2xl md:pt-5";
  const link = "mx-auto mt-3 block px-2 py-1 text-xs text-stone-500 underline";

  return (
    <div className="fixed inset-0 z-40 md:flex md:items-center md:justify-center md:p-4">
      <div className="fade-in absolute inset-0 bg-black/45" onClick={done ? () => onAdded(done) : onClose} />
      <div ref={box} role="dialog" aria-modal="true" aria-label="Add someone" tabIndex={-1} className={`${sheet} outline-none`}>
        {done ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center text-center" onClick={() => onAdded(done)}>
            <Seal className="seal-stamp h-28 w-28 text-pink-500 drop-shadow-lg" keyColor="#f3f1ec" />
            <h2 className="fade-late mt-6 text-3xl">Sealed.</h2>
            <p className="fade-late mt-1 text-stone-500">It opens only if it&apos;s mutual.</p>
            <button data-first className="sr-only" onClick={() => onAdded(done)}>Done</button>
          </div>
        ) : (<>
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-rose-300 md:hidden" />
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-1.5" role="img" aria-label={`Step ${step} of 2`}>
              {[1, 2].map((i) => <i key={i} className={`h-[3px] w-6 rounded-full ${i <= step ? "bg-pink-500" : "bg-rose-300"}`} />)}
              <span className="ml-2 text-xs font-semibold text-stone-500">{step} of 2</span>
            </div>
            {step > 1 ? <button onClick={back} className="text-xs font-semibold text-stone-500">Back</button> : <button onClick={onClose} className="text-xs font-semibold text-stone-500">Cancel</button>}
          </div>

          {step === 1 && (
            <form onSubmit={next1}>
              <h2 className="text-3xl leading-tight">Who&apos;s on your mind?</h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name" aria-label="First name" autoComplete="off" className={field} />
                <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name" aria-label="Last name" autoComplete="off" className={field} />
              </div>
              <p className="mt-2 text-xs text-stone-500">Use the full name they signed up with, since a nickname might not match.</p>
              {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
              <button className={`${btn} mt-5 w-full`}>Continue</button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={(e) => { e.preventDefault(); seal(); }}>
              <h2 className="text-3xl leading-tight">How should they hear about it?</h2>
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="What they will see">
                {PHRASES.map((p) => (
                  <button key={p} type="button" data-first={p === PHRASES[0] || undefined} onClick={() => { setPhrase(p); setNotify(true); }} aria-pressed={notify && p === phrase}
                    className={`rounded-xl border px-3 py-1.5 text-sm ${notify && p === phrase ? "border-rose-950 bg-rose-950 text-rose-100" : "border-rose-200 bg-white text-rose-950 hover:border-rose-950"}`}>{p}</button>
                ))}
              </div>
              <p className="mt-4 bg-rose-50 p-3 text-sm text-rose-950" aria-live="polite">
                {notify ? <>They&apos;ll see: <b>{phraseSentence(phrase)}</b></> : "No note will be sent. Your pick is still sealed."}
              </p>
              {notify && (showEmail ? (
                <div className="mt-4">
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their school email" aria-label="Their school email" autoComplete="off" className={field} />
                  <p className="mt-2 text-xs text-stone-500">If they&apos;re not on {BRAND} yet, we&apos;ll email them. Never with your name.</p>
                  {tip ? (
                    <ol className="mt-3 list-decimal space-y-1 bg-rose-50 p-3 pl-7 text-xs text-stone-600">
                      <li>Open your school email and tap <b>Compose</b>.</li>
                      <li>Start typing their name in the <b>To</b> field.</li>
                      <li>Their school address shows up. Copy it and paste it here. You don&apos;t have to send anything.</li>
                    </ol>
                  ) : <button type="button" onClick={() => setTip(true)} className="mt-2 text-xs font-semibold text-stone-500 underline">Don&apos;t know it?</button>}
                </div>
              ) : (
                <button type="button" onClick={() => setShowEmail(true)} className="mt-4 block text-left text-sm text-rose-950 underline">Add their school email so it reaches them if they&apos;re not on {BRAND} yet</button>
              ))}
              {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
              <button disabled={busy} className={`${btn} mt-5 w-full`}>{busy ? "Sealing…" : "Seal it"}</button>
              <button type="button" onClick={() => setNotify((n) => !n)} className={link}>{notify ? "Don’t notify them" : "Notify them after all"}</button>
            </form>
          )}
        </>)}
      </div>
    </div>
  );
}

const HINT_ERRORS = {
  "bad-hint": "That can't include links, emails or phone numbers, and must be 140 characters or less.",
  "bad-question": "Leave out names. Ask about a class, place or time instead.",
  empty: "Answer at least one thing, or write a line.",
};

function Modal({ label, onClose, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={label}>{children}</div>
    </div>
  );
}

// The crush asks for a hint, and can add one question of their own for the other person to answer.
function RequestHintModal({ person, onClose, onSend }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    try { await onSend(question.trim()); } catch (e) { setError(HINT_ERRORS[e?.code] ? HINT_ERRORS[e.code] : e?.code === "too-many" ? "You've asked a lot today. Try again tomorrow." : "Something went wrong. Please try again."); setBusy(false); }
  };
  return (
    <Modal label="Ask for a hint" onClose={onClose}>
      <h2 className="text-2xl text-rose-950">Ask Person {person} for a hint</h2>
      <p className="mt-2 text-sm text-stone-600">Only they&apos;ll be asked. They can answer, and they&apos;ll never see your name. You can add one question of your own, like “are you in my Tuesday lecture?”</p>
      <textarea
        value={question} onChange={(e) => setQuestion(e.target.value.slice(0, 140))} rows={2} maxLength={140}
        placeholder="Your question (optional)" className={`${field} mt-3 resize-none text-sm`}
      />
      <p className="mt-1 text-xs text-stone-500">{question.length}/140. They can answer yes or no. No links or contact info.</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={go} disabled={busy} className={`${btn} flex-1`}>{busy ? "Sending…" : "Ask for a hint"}</button>
        <button onClick={onClose} className="rounded-xl px-4 text-sm font-semibold text-stone-500 hover:text-rose-700">Cancel</button>
      </div>
    </Modal>
  );
}

// The person who picked answers: tap yes or no on any of the questions, answer the question they were asked, and/or write a line.
function HintComposer({ ask, onClose, onSent }) {
  const [answers, setAnswers] = useState({});
  const [reply, setReply] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (id, v) => setAnswers((a) => (a[id] === v ? Object.fromEntries(Object.entries(a).filter(([k]) => k !== id)) : { ...a, [id]: v }));
  const go = async () => {
    setBusy(true); setError("");
    try { await sendHint(ask.id, { answers, text: text.trim(), answer: reply }); onSent(); }
    catch (e) { setError(HINT_ERRORS[e?.code] || "Something went wrong. Please try again."); setBusy(false); }
  };
  const pill = (on) => `rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-rose-600 bg-rose-600 text-white" : "border-rose-300 text-rose-700 hover:bg-rose-50"}`;
  return (
    <Modal label="Send a hint" onClose={onClose}>
      <h2 className="text-2xl text-rose-950">Send a hint</h2>
      <p className="mt-2 text-sm text-stone-600">Someone you picked wants a clue. They won&apos;t see your name, and you can answer as little or as much as you like.</p>
      {ask.question && (
        <div className="mt-4 rounded-xl bg-rose-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">They asked</p>
          <p className="mt-1 text-sm text-rose-950">“{ask.question}”</p>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setReply(reply === "yes" ? null : "yes")} className={pill(reply === "yes")}>Yes</button>
            <button onClick={() => setReply(reply === "no" ? null : "no")} className={pill(reply === "no")}>No</button>
          </div>
        </div>
      )}
      <ul className="mt-4 divide-y divide-rose-100">
        {HINT_QUESTIONS.map((q) => (
          <li key={q.id} className="flex items-center justify-between gap-3 py-2">
            <span className="text-sm text-rose-950">{q.text}</span>
            <span className="flex shrink-0 gap-1.5">
              <button onClick={() => set(q.id, true)} className={pill(answers[q.id] === true)}>Yes</button>
              <button onClick={() => set(q.id, false)} className={pill(answers[q.id] === false)}>No</button>
            </span>
          </li>
        ))}
      </ul>
      <textarea
        value={text} onChange={(e) => setText(e.target.value.slice(0, 140))} rows={2} maxLength={140}
        placeholder="Or write your own hint (optional)" className={`${field} mt-3 resize-none text-sm`}
      />
      <p className="mt-1 text-xs text-stone-500">{text.length}/140. A hint, not a giveaway. No links or contact info.</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={go} disabled={busy} className={`${btn} flex-1`}>{busy ? "Sending…" : "Send hint"}</button>
        <button onClick={onClose} className="rounded-xl px-4 text-sm font-semibold text-stone-500 hover:text-rose-700">Not now</button>
      </div>
    </Modal>
  );
}

// One person who picked you. They're only ever "Person 1", "Person 2"... with whatever hint they left and any answer.
function PersonRow({ r, onAsk, onHide, onBlock, onReport }) {
  const said = r.answers.map((a) => ({ text: HINT_QUESTIONS.find((q) => q.id === a.q)?.text, yes: a.a })).filter((a) => a.text);
  const link = "underline hover:text-rose-700";
  const pill = "mt-2 rounded-full border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50";
  return (
    <li className="py-3 text-left">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-rose-950">Person {r.n}<span className="block text-sm font-normal text-stone-600">{phraseSentence(r.phrase || DEFAULT_PHRASE)}</span></span>
        <span className="flex gap-3 text-xs font-semibold text-stone-500">
          <button onClick={() => onHide(r.id)} className={link}>Hide</button>
          <button onClick={() => onBlock(r.id)} className={link}>Block</button>
          {(r.firstHint || r.text) && <button onClick={() => onReport(r.id)} className={link}>Report</button>}
        </span>
      </div>
      {r.firstHint && <p className="mt-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-950">“{r.firstHint}”</p>}
      {r.state === "sent" && (
        <div className="mt-2">
          {r.question && r.answer && <p className="text-sm text-rose-950">You asked “{r.question}”: <b>{r.answer === "yes" ? "Yes" : "No"}</b></p>}
          {said.length > 0 && (
            <ul className="mt-1 space-y-1 text-sm text-rose-950">
              {said.map((a) => <li key={a.text}>{a.text}: <b>{a.yes ? "Yes" : "No"}</b></li>)}
            </ul>
          )}
          {r.text && <p className="mt-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-950">“{r.text}”</p>}
        </div>
      )}
      {r.state === "idle" && <button onClick={() => onAsk(r)} className={pill}>{r.firstHint ? "Ask for another hint" : "Ask for a hint"}</button>}
      {r.state === "waiting" && <p className="mt-2 text-xs text-stone-500">Hint requested. We&apos;ll tell you if they reply.</p>}
    </li>
  );
}

// Everyone who picked you, and any hint requests from people you picked, live in this one card. It only exists when
// there is something in it.
const SHOWN = 3;
function PeoplePanel({ data, onAsk, onSend, onDecline, onBlockAsker, onHide, onBlock, onReport }) {
  const [all, setAll] = useState(false);
  const { asks, rows } = data;
  if (!asks.length && !rows.length) return null;
  const shown = all ? rows : rows.slice(0, SHOWN);
  const link = "underline hover:text-rose-700";
  return (
    <section className="rounded-2xl border border-rose-200 bg-white p-5">
      {asks.length > 0 && (
        <div className={rows.length ? "mb-4 border-b border-rose-100 pb-4" : ""}>
          <h2 className="text-2xl text-rose-950">{asks.length === 1 ? "Someone you picked wants a hint" : `${asks.length} people you picked want a hint`}</h2>
          <p className="mt-1 text-sm text-stone-600">Send a clue about yourself. They&apos;ll never see your name.</p>
          <button onClick={() => onSend(asks[0])} className={`${btn} mt-3 w-full`}>Send a hint</button>
          <div className="mt-2 flex justify-center gap-4 text-xs font-semibold text-stone-500">
            <button onClick={() => onDecline(asks[0].id)} className={link}>Not now</button>
            <button onClick={() => onBlockAsker(asks[0].id)} className={link}>Block</button>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <div>
          <p className="label">For you</p>
          <p className="mt-1 text-sm text-stone-600">We can&apos;t tell you who. Ask for a hint, or pick them if you think you know. If they picked you too, you&apos;ll match.</p>
          <ul className="mt-2 divide-y divide-rose-100">
            {shown.map((r) => <PersonRow key={r.id} r={r} onAsk={onAsk} onHide={onHide} onBlock={onBlock} onReport={onReport} />)}
          </ul>
          {rows.length > SHOWN && !all && <button onClick={() => setAll(true)} className="mt-1 text-xs font-semibold text-rose-700 underline">Show {rows.length - SHOWN} more</button>}
        </div>
      )}
    </section>
  );
}


export default function Pick() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [toast, show] = useToast();
  const push = usePush(show, user?.uid);
  const { inv, invite } = useInvite(show);
  const [picks, setPicks] = useState(undefined);
  const [max, setMax] = useState(5);                // null means no limit
  const [match, setMatch] = useState(null);
  const [askOpen, setAskOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hints, setHints] = useState({ asks: [], rows: [] });
  const [composing, setComposing] = useState(null);  // the hint request being answered
  const [askingHint, setAskingHint] = useState(null); // the person (row) being asked
  const [adding, setAdding] = useState(false);       // the "Add someone" sheet
  const [openId, setOpenId] = useState(null);        // the pick whose detail screen is open

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  // Ask about notifications once, the first time they land here, since now there's a reason: knowing when someone picks them.
  useEffect(() => {
    if (!user?.hasProfile) return;
    if ((push.state === "off" || push.state === "ios-install") && read(ASKED) !== "1") { write(ASKED, "1"); setAskOpen(true); }
  }, [user, push.state]);

  const refreshMatch = useCallback(() => {
    getHints().then(setHints).catch(() => {});
    return getMatch().then((r) => setMatch(r.match)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!user?.hasProfile) return;
    let live = true;
    listPicks().then((r) => {
      if (!live) return;
      const local = labels();
      for (const x of r.picks) if (!x.label && local[x.id]) { labelPick(x.id, local[x.id]).catch(() => {}); x.label = local[x.id]; }
      setPicks(r.picks);
      if (r.max !== undefined) setMax(r.max);
    }).catch(() => live && setPicks([]));
    refreshMatch();
    // A match can happen at any moment, so check again now and then and whenever you come back to the tab.
    const t = setInterval(refreshMatch, 15000);
    const onVis = () => document.visibilityState === "visible" && refreshMatch();
    document.addEventListener("visibilitychange", onVis);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [user, refreshMatch]);

  const closeSheet = useCallback(() => setAdding(false), []);
  const added = useCallback(async (r) => {
    setAdding(false);
    try { setPicks((await listPicks()).picks); } catch {}
    if (r?.matched) refreshMatch();
  }, [refreshMatch]);

  if (!ready || !user?.hasProfile || picks === undefined) return null;

  const remove = async (id) => {
    setBusy(true);
    try { await removePick(id); setPicks((p) => p.filter((x) => x.id !== id)); setOpenId(null); } catch { show("Something went wrong. Please try again."); }
    setBusy(false);
  };
  const nameIt = (id, name) => {
    labelPick(id, name).catch(() => {});
    setPicks((p) => p.map((x) => (x.id === id ? { ...x, label: name } : x)));
  };
  const hintIt = async (id, hint) => {
    try { await setPickHint(id, hint); setPicks((p) => p.map((x) => (x.id === id ? { ...x, hint } : x))); return true; }
    catch (e) { show(e.code === "bad-hint" ? "Hints can't include links, emails or phone numbers, and must be 140 characters or less." : "Something went wrong. Please try again."); return false; }
  };
  const resume = async (id) => {
    setBusy(true);
    try {
      const r = await resumePick(id);
      setPicks((await listPicks()).picks);
      if (r.matched) { setOpenId(null); refreshMatch(); } else show("Added back.");
    } catch { show("Something went wrong. Please try again."); }
    setBusy(false);
  };

  const loadHints = () => getHints().then(setHints).catch(() => {});
  const askHint = async (question) => {
    await requestHint(askingHint.id, question);
    setAskingHint(null);
    show(`Asked Person ${askingHint.n} for a hint. We'll tell you if they reply.`, 4500);
    loadHints();
  };
  const hintSent = () => { setComposing(null); show("Hint sent. They won't know it's you."); loadHints(); };
  const dropHint = (key, id) => setHints((h) => ({ ...h, [key]: h[key].filter((x) => x.id !== id) }));
  const declineAsk = (id) => { declineHint(id).catch(() => {}); dropHint("asks", id); };
  const hideOne = (id) => { hideHint(id).catch(() => {}); dropHint("rows", id); };
  const blockOne = async (id) => {
    try { await blockHinter(id); dropHint("rows", id); show("Blocked. They can't send you anything else.", 4500); } catch { show("Something went wrong. Please try again."); }
  };
  const reportOne = async (id) => {
    try { await reportHint(id); dropHint("rows", id); show("Reported and blocked. Thank you.", 4500); } catch { show("Something went wrong. Please try again."); }
  };
  const blockAskerOne = async (id) => {
    try { await blockAsker(id); dropHint("asks", id); show("Blocked.", 3500); } catch { show("Something went wrong. Please try again."); }
  };

  const map = labels();
  const full = max !== null && picks.length >= max;
  const matched = !!match;
  const held = picks.filter((p) => p.paused).length;
  const open = openId ? picks.find((p) => p.id === openId) : null;
  const count = max === null ? `${picks.length} added` : `${picks.length} of ${max}`;

  return (
    <Shell size="app">
      <Toast text={toast} />
      {askingHint && <RequestHintModal person={askingHint.n} onClose={() => setAskingHint(null)} onSend={askHint} />}
      {composing && <HintComposer ask={composing} onClose={() => setComposing(null)} onSent={hintSent} />}
      {adding && <AddSheet onClose={closeSheet} onAdded={added} />}
      {askOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={() => setAskOpen(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Notifications">
            <h2 className="text-2xl text-rose-950">Want to know when someone picks you?</h2>
            {push.state === "ios-install" ? (
              <>
                <p className="mt-2 text-sm text-stone-600">On iPhone, notifications need {BRAND} on your Home Screen first. It takes about 30 seconds:</p>
                <ol className="mt-3 space-y-2 text-sm text-stone-700">
                  {[
                    <>Tap the <b>Share</b> button (the square with an arrow) at the bottom of Safari. If you don&apos;t see it, tap the <b>···</b> menu first.</>,
                    <>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</>,
                    <>Close Safari and open <b>{BRAND}</b> from the new icon on your Home Screen. Sign in if it asks.</>,
                    <>Tap the <b>bell</b> at the top, then <b>Allow</b>.</>,
                  ].map((s, i) => (
                    <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center bg-rose-950 text-xs font-bold text-rose-100">{i + 1}</span><span>{s}</span></li>
                  ))}
                </ol>
                <p className="mt-3 text-xs text-stone-500">Needs iOS 16.4 or newer. Using Chrome on iPhone? Open this page in Safari for these steps.</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-stone-600">Turn on notifications and we&apos;ll tell you the moment someone sends you a note, or you match. It never says who, just that there&apos;s news.</p>
            )}
            <div className="mt-4 flex gap-2">
              {push.state === "off" && <button onClick={async () => { await push.turnOn(); setAskOpen(false); }} disabled={push.busy} className={`${btn} flex-1`}>Turn on notifications</button>}
              <button onClick={() => setAskOpen(false)} className={push.state === "off" ? "rounded-xl px-4 text-sm font-semibold text-stone-500 hover:text-rose-950" : `${btn} flex-1`}>{push.state === "ios-install" ? "Got it" : "Not now"}</button>
            </div>
          </div>
        </div>
      )}
      <Header>
        <IconButton label={push.state === "on" ? "Notifications on" : "Turn on notifications"} onClick={push.state === "ios-install" ? () => setAskOpen(true) : push.toggle} dot={push.state === "on"}>
          <BellIcon off={push.state !== "on"} />
        </IconButton>
        <IconButton label="Invite friends" onClick={invite}><ShareIcon /></IconButton>
        <IconButton label="Settings" onClick={() => router.push("/settings")}><GearIcon /></IconButton>
      </Header>

      {open ? (
        <div className="mx-auto max-w-md">
          <PickDetail pick={open} label={open.label || map[open.id]} matched={matched} busy={busy} onBack={() => setOpenId(null)} onRemove={remove} onResume={resume} onName={nameIt} onHint={hintIt} />
        </div>
      ) : (
        <div className="mx-auto max-w-md space-y-5">
          <EventBanner />
          {match && (
            <button onClick={() => router.push("/match")} className="flex w-full items-center gap-3 rounded-xl bg-rose-950 p-4 text-left text-rose-100">
              <Seal className="h-7 w-7 shrink-0 text-[#e5546b]" keyColor="#16141c" />
              <span>
                <span className="block font-serif text-xl leading-tight">It opened. You both picked each other.</span>
                <span className="block text-xs opacity-75">It&apos;s open for a limited time. Tap to see who.</span>
              </span>
            </button>
          )}

          {(push.state === "off" || push.state === "ios-install") && (
            <button onClick={push.state === "ios-install" ? () => setAskOpen(true) : push.turnOn} disabled={push.busy} className="flex w-full items-center gap-3 border border-rose-200 bg-rose-50 p-3 text-left">
              <BellIcon off />
              <span className="min-w-0 flex-1 text-sm text-rose-950"><b>Turn on notifications</b><span className="block text-xs text-stone-600">So you know the moment someone picks you or you match.</span></span>
              <span className="text-xs font-semibold text-rose-700">{push.state === "ios-install" ? "How" : "Turn on"}</span>
            </button>
          )}

          <PeoplePanel
            data={hints} onAsk={setAskingHint} onSend={setComposing} onDecline={declineAsk} onBlockAsker={blockAskerOne}
            onHide={hideOne} onBlock={blockOne} onReport={reportOne}
          />

          <section>
            <p className="label">Your picks</p>
            {picks.length > 0 ? (
              <ul className={`${card} mt-2 divide-y divide-rose-200 !py-1`}>
                {picks.map((p) => <PickRow key={p.id} pick={p} label={p.label || map[p.id]} matched={matched} onOpen={setOpenId} />)}
              </ul>
            ) : (
              <p className={`${card} mt-2 text-sm text-stone-600`}>Nobody yet. Add the first person who comes to mind. Nobody ever sees who you picked.</p>
            )}
            {held > 0 && !matched && <p className="mt-3 bg-rose-50 p-3 text-xs text-stone-600">Your last match is over. Open a pick and tap <b>Add back</b> if you&apos;d still like to pick them.</p>}
          </section>

          {matched ? (
            <p className="bg-rose-50 p-4 text-sm text-stone-600">You&apos;re matched. You can add new picks when this match ends. Your other picks are on hold until then.</p>
          ) : full ? (
            <p className="bg-rose-50 p-4 text-sm text-stone-600">You have {max} picks, the most you can keep at once. Open one and remove it if you want to pick someone else.</p>
          ) : (
            <button onClick={() => setAdding(true)} className={`${btn} w-full`}>+ Add someone <span className="ml-2 font-normal opacity-80">{count}</span></button>
          )}

          <p className="text-center text-sm text-stone-500">
            {BRAND} is better with more people.{" "}
            <button onClick={invite} className="font-semibold text-rose-700 underline">Invite your friends</button>
            {inv?.uses > 0 && <span className="text-stone-400"> · {inv.uses} joined with your link</span>}
          </p>
        </div>
      )}
      <Blocked show={show} />
    </Shell>
  );
}
