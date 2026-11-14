"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card, btn, field } from "../lib";
import { EventBanner } from "../event/EventBanner";
import { BRAND } from "../brand";
import { disablePush, enablePush, pushState } from "../push";
import { HINT_QUESTIONS } from "../hintQuestions";
import { addPick, blockAsker, blockHinter, checkMember, declineHint, getHints, getInvites, getMatch, hideHint, isCollegeEmail, labelPick, listBlocks, listPicks, removePick, reportHint, requestHint, resumePick, sendHint, setPickHint, unblockUser, useAuth } from "../firebase";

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

// The name shows on every device. Picks saved before names were kept have none, so you can add one.
function PickRow({ pick, label, onRemove, onResume, onName, onHint, matched, busy }) {
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [hinting, setHinting] = useState(false);
  const [hintDraft, setHintDraft] = useState("");
  const saveHint = (e) => { e.preventDefault(); onHint(pick.id, hintDraft.trim()); setHinting(false); };
  const save = (e) => { e.preventDefault(); if (draft.trim()) onName(pick.id, draft.trim()); setNaming(false); };
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 font-bold text-rose-700">
        {(label || "?").trim()[0]?.toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        {naming ? (
          <form onSubmit={save} className="flex items-center gap-2">
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} placeholder="Their name" className="w-full rounded-lg border border-rose-200 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-pink-400" />
            <button className="shrink-0 text-xs font-semibold text-rose-700 underline">Save</button>
          </form>
        ) : (
          <p className="truncate font-semibold text-rose-950">{label || "Saved pick"}{!label && <button onClick={() => { setDraft(""); setNaming(true); }} className="ml-2 text-xs font-normal text-stone-500 underline">Add name</button>}</p>
        )}
        <p className="text-xs text-stone-500">{pick.paused ? (matched ? "On hold while you're matched." : "On hold since your match.") : "Saved. If they pick you too, you'll both know right away."}</p>
        {hinting ? (
          <form onSubmit={saveHint} className="mt-1 space-y-1">
            <textarea autoFocus value={hintDraft} onChange={(e) => setHintDraft(e.target.value.slice(0, 140))} rows={2} maxLength={140} placeholder="A hint, like “we have the same 9am class”" className="w-full resize-none rounded-lg border border-rose-200 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-pink-400" />
            <div className="flex items-center gap-3 text-xs">
              <button className="font-semibold text-rose-700 underline">Save hint</button>
              <button type="button" onClick={() => setHinting(false)} className="text-stone-500 underline">Cancel</button>
              <span className="text-stone-400">{hintDraft.length}/140. No links or contact info. They never learn who you are.</span>
            </div>
          </form>
        ) : (
          <p className="text-xs text-stone-500">
            {pick.hint ? <>Your hint: &ldquo;{pick.hint}&rdquo; </> : null}
            <button onClick={() => { setHintDraft(pick.hint || ""); setHinting(true); }} className="font-semibold text-rose-700 underline">{pick.hint ? "Change" : "Add a hint"}</button>
          </p>
        )}
      </div>
      {pick.paused && !matched && <button onClick={() => onResume(pick.id)} disabled={busy} className="shrink-0 rounded-full border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50">Add back</button>}
      <button onClick={() => onRemove(pick.id)} disabled={busy} className="shrink-0 text-xs font-semibold text-stone-500 underline hover:text-rose-700">Remove</button>
    </li>
  );
}

function AddForm({ full, matched, onAdded }) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState(false);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const validEmail = isCollegeEmail(email);

  // Once a full name is typed, we quietly check whether that one person is on the app. If so they'll be notified there,
  // so the email invite isn't offered. Names already checked are remembered, so retyping doesn't use up the daily limit.
  const [known, setKnown] = useState(false);
  const seen = useRef({});
  useEffect(() => {
    const f = first.trim(), l = last.trim();
    if (!f || !l) { setKnown(false); return; }
    const key = `${f} ${l}`.toLowerCase();
    if (key in seen.current) { setKnown(seen.current[key]); return; }
    setKnown(false);
    let live = true;
    const t = setTimeout(() => {
      checkMember(f, l).then((r) => { seen.current[key] = !!r.member; if (live) setKnown(!!r.member); }).catch(() => {});
    }, 800);
    return () => { live = false; clearTimeout(t); };
  }, [first, last]);
  const invite = note && !known;

  if (matched) {
    return <p className="rounded-xl bg-rose-50 p-4 text-sm text-stone-600">You&apos;re matched. You can add new picks when this match ends. Your other picks are on hold until then.</p>;
  }
  if (full) {
    return <p className="rounded-xl bg-rose-50 p-4 text-sm text-stone-600">You have 5 picks, the most you can keep at once. Remove one if you want to pick someone else.</p>;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!first.trim() || !last.trim()) return setError("Enter their first and last name.");
    if (invite && !validEmail) return setError("Add their school email to send the anonymous note, or uncheck it.");
    setError("");
    setBusy(true);
    try {
      const r = await addPick({ first: first.trim(), last: last.trim(), email: invite ? email.trim().toLowerCase() : "", note: invite, hint: hint.trim() });
      const map = labels(); map[r.id] = `${first.trim()} ${last.trim()}`; write(LABELS, JSON.stringify(map));
      const msg =
        r.note === "limit-week" ? "Saved. You can send one anonymous note a week, so that one wasn't sent."
        : r.note === "limit-total" ? "Saved. You've used all your anonymous notes for now."
        : r.note === "not-configured" || r.note === "send-failed" ? "Saved. The anonymous note couldn't be sent right now."
        : "Saved.";
      setFirst(""); setLast(""); setEmail(""); setNote(false); setHint("");
      onAdded(msg, r.matched);
    } catch (err) {
      const c = err?.code;
      setError(
        c === "not-yourself" ? "That's your own email."
        : c === "bad-name" ? "Enter their real first and last name."
        : c === "bad-email" ? "Use their school email, or leave it blank."
        : c === "other-school" ? "You can only add people at your own school."
        : c === "bad-hint" ? "Hints can't include links, emails or phone numbers, and must be 140 characters or less."
        : c === "matched" ? "You're matched right now. You can add picks when the match ends."
        : c === "full" ? "You already have 5 picks. Remove one first."
        : c === "limit-week" ? "You've added 7 people this week. Try again in a few days."
        : c === "too-many" ? "That's a lot of changes today. Try again tomorrow."
        : "Something went wrong. Please try again."
      );
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name" autoComplete="off" className={field} />
        <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name" autoComplete="off" className={field} />
      </div>
      <p className="-mt-1 text-xs text-stone-500">Just a name is enough. Use the full name they signed up with, since a nickname might not match.</p>
      <div>
        <textarea
          value={hint} onChange={(e) => setHint(e.target.value.slice(0, 140))} rows={2} maxLength={140}
          placeholder="Add a hint (optional), like “we have the same 9am class”" className={`${field} resize-none text-sm`}
        />
        <p className="mt-1 text-xs text-stone-500">{hint.length}/140. If they&apos;re on {BRAND}, they&apos;ll see it in the app. A hint, not a giveaway. No links or contact info. They never learn who you are.</p>
      </div>
      {known ? (
        <p className="rounded-xl bg-rose-50 p-3 text-xs text-stone-600">They&apos;ll get a notification that someone is interested, and they can ask you for more hints. They never learn who you are.</p>
      ) : (<>
      <label className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950">
        <input type="checkbox" checked={note} onChange={(e) => setNote(e.target.checked)} className="mt-1 accent-rose-600" />
        <span>
          <b>Also email them an anonymous invite</b>
          <span className="mt-0.5 block text-xs text-stone-500">So they hear about it even if they haven&apos;t joined yet. They get “Someone on {BRAND} connected with you,” with your hint if you wrote one. You can send one to a person once.</span>
        </span>
      </label>
      {note && (
        <div className="space-y-3">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their school email" autoComplete="off" className={field} />
          <details className="text-xs text-stone-500">
            <summary className="cursor-pointer font-semibold underline">Can&apos;t find their email?</summary>
            <ol className="mt-2 list-decimal space-y-1 rounded-xl bg-rose-50 p-3 pl-7 text-stone-600">
              <li>Open your school email and tap <b>Compose</b>.</li>
              <li>Start typing their name in the <b>To</b> field.</li>
              <li>Their school address shows up. Copy it and paste it here. You don&apos;t have to send anything.</li>
            </ol>
          </details>
        </div>
      )}
      </>)}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={`${btn} w-full`}>{busy ? "Adding…" : "Add"}</button>
    </form>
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
      <h2 className="text-lg font-bold text-rose-950">Ask Person {person} for a hint</h2>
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
      <h2 className="text-lg font-bold text-rose-950">Send a hint</h2>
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
        <span className="font-semibold text-rose-950">Person {r.n}</span>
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
    <section className="rounded-2xl border border-rose-200 bg-white p-5 text-center">
      {asks.length > 0 && (
        <div className={rows.length ? "mb-4 border-b border-rose-100 pb-4" : ""}>
          <h2 className="text-lg font-bold text-rose-950">{asks.length === 1 ? "Someone you picked wants a hint" : `${asks.length} people you picked want a hint`}</h2>
          <p className="mt-1 text-sm text-stone-600">Send a clue about yourself. They&apos;ll never see your name.</p>
          <button onClick={() => onSend(asks[0])} className={`${btn} mt-3`}>Send a hint</button>
          <div className="mt-2 flex justify-center gap-4 text-xs font-semibold text-stone-500">
            <button onClick={() => onDecline(asks[0].id)} className={link}>Not now</button>
            <button onClick={() => onBlockAsker(asks[0].id)} className={link}>Block</button>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <div>
          <h2 className="text-lg font-bold text-rose-950">{rows.length === 1 ? "Someone thought you were interesting" : `${rows.length} people thought you were interesting`}</h2>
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

  if (!ready || !user?.hasProfile || picks === undefined) return null;

  const remove = async (id) => {
    setBusy(true);
    try { await removePick(id); setPicks((p) => p.filter((x) => x.id !== id)); } catch { show("Something went wrong. Please try again."); }
    setBusy(false);
  };
  const nameIt = (id, name) => {
    labelPick(id, name).catch(() => {});
    setPicks((p) => p.map((x) => (x.id === id ? { ...x, label: name } : x)));
  };
  const hintIt = async (id, hint) => {
    try { await setPickHint(id, hint); setPicks((p) => p.map((x) => (x.id === id ? { ...x, hint } : x))); show(hint ? "Hint saved. They won't know it's you." : "Hint removed."); }
    catch (e) { show(e.code === "bad-hint" ? "Hints can't include links, emails or phone numbers, and must be 140 characters or less." : "Something went wrong. Please try again."); }
  };
  const resume = async (id) => {
    setBusy(true);
    try {
      const r = await resumePick(id);
      setPicks((await listPicks()).picks);
      if (r.matched) refreshMatch(); else show("Added back.");
    } catch { show("Something went wrong. Please try again."); }
    setBusy(false);
  };
  const added = async (msg, matched) => {
    show(msg);
    try { setPicks((await listPicks()).picks); } catch {}
    if (matched) refreshMatch();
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

  return (
    <Shell size="app">
      <Toast text={toast} />
      {askingHint && <RequestHintModal person={askingHint.n} onClose={() => setAskingHint(null)} onSend={askHint} />}
      {composing && <HintComposer ask={composing} onClose={() => setComposing(null)} onSent={hintSent} />}
      {askOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={() => setAskOpen(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Notifications">
            <h2 className="text-lg font-bold text-rose-950">Want to know when someone picks you?</h2>
            {push.state === "ios-install" ? (
              <p className="mt-2 text-sm text-stone-600">On iPhone, notifications work once {BRAND} is on your Home Screen. In Safari, tap the Share button, then <b>Add to Home Screen</b>, then open {BRAND} from the new icon and tap the bell.</p>
            ) : (
              <p className="mt-2 text-sm text-stone-600">Turn on notifications and we&apos;ll tell you the moment someone thinks you&apos;re interesting, or you match. It never says who, just that there&apos;s news.</p>
            )}
            <div className="mt-4 flex gap-2">
              {push.state === "off" && <button onClick={async () => { await push.turnOn(); setAskOpen(false); }} disabled={push.busy} className={`${btn} flex-1`}>Turn on notifications</button>}
              <button onClick={() => setAskOpen(false)} className={push.state === "off" ? "rounded-xl px-4 text-sm font-semibold text-stone-500 hover:text-rose-700" : `${btn} flex-1`}>{push.state === "ios-install" ? "Got it" : "Not now"}</button>
            </div>
          </div>
        </div>
      )}
      <Header>
        <IconButton label={push.state === "on" ? "Notifications on" : "Turn on notifications"} onClick={push.toggle} dot={push.state === "on"}>
          <BellIcon off={push.state !== "on"} />
        </IconButton>
        <IconButton label="Invite friends" onClick={invite}><ShareIcon /></IconButton>
        <IconButton label="Settings" onClick={() => router.push("/settings")}><GearIcon /></IconButton>
      </Header>

      <div className="space-y-4">
        <EventBanner />
        {match && (
          <section className="rounded-2xl bg-rose-950 p-6 text-center text-white">
            <h2 className="text-2xl font-extrabold">You have a match</h2>
            <p className="mt-1 text-white/70">You both picked each other. It&apos;s open for a limited time.</p>
            <button onClick={() => router.push("/match")} className="mt-4 rounded-xl bg-white px-6 py-2.5 font-bold text-rose-800 hover:bg-rose-50">See who it is</button>
          </section>
        )}

        <PeoplePanel
          data={hints} onAsk={setAskingHint} onSend={setComposing} onDecline={declineAsk} onBlockAsker={blockAskerOne}
          onHide={hideOne} onBlock={blockOne} onReport={reportOne}
        />

        <section className={`${card} ${picks.length > 0 ? "md:grid md:grid-cols-2 md:gap-0 md:p-0" : ""}`}>
          {picks.length > 0 && (
            <div className="md:p-7">
              <h2 className="text-xl font-bold">Your picks</h2>
              <ul className="mt-3 divide-y divide-rose-100">
                {picks.map((p) => <PickRow key={p.id} pick={p} label={p.label || map[p.id]} onRemove={remove} onResume={resume} onName={nameIt} onHint={hintIt} matched={matched} busy={busy} />)}
              </ul>
              {held > 0 && !matched && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-stone-600">Your last match is over. Tap <b>Add back</b> on anyone you&apos;d still like to pick.</p>}
            </div>
          )}
          <div className={picks.length > 0 ? "mt-6 border-t border-rose-100 pt-6 md:mt-0 md:border-l md:border-t-0 md:p-7" : ""}>
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="text-xl font-bold">Who&apos;s on your mind?</h1>
              <span className="text-xs font-semibold text-stone-500">{max === null ? `${picks.length} added` : `${picks.length} of ${max} added`}</span>
            </div>
            <div className="mt-3"><AddForm full={full} matched={matched} onAdded={added} /></div>
          </div>
        </section>

        <p className="text-center text-sm text-stone-500">
          {BRAND} is better with more people.{" "}
          <button onClick={invite} className="font-semibold text-rose-700 underline">Invite your friends</button>
          {inv?.uses > 0 && <span className="text-stone-400"> · {inv.uses} joined with your link</span>}
        </p>
      </div>
      <Blocked show={show} />
    </Shell>
  );
}
