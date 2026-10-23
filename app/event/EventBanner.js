"use client";
import { useEffect, useState } from "react";
import { EVENT } from "./config";
import { eventEnter, eventStatus, eventWithdraw } from "../firebase";
import { btn } from "../lib";

const DISMISS = `cc_event_${EVENT.id}`;
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// A slim, dismissible banner for the optional event. Entering is a separate choice from picks: picks stay private.
export function EventBanner() {
  const [st, setSt] = useState(null);       // { open, entered, chosen }
  const [hidden, setHidden] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!EVENT.on) return;
    setHidden(read(DISMISS) === "1");
    eventStatus().then(setSt).catch(() => {});
  }, []);

  if (!EVENT.on || !st || !st.on) return null;
  if (!st.open && !st.entered) return null;
  if (hidden && !st.entered) return null;

  const enter = async () => {
    setBusy(true); setError("");
    try { await eventEnter(); setSt({ ...st, entered: true }); setConfirming(false); }
    catch (e) { setError(e?.code === "closed" ? "Entries just closed." : "Something went wrong. Please try again."); }
    setBusy(false);
  };
  const withdraw = async () => {
    setBusy(true);
    try { await eventWithdraw(); setSt({ ...st, entered: false, chosen: false }); } catch {}
    setBusy(false);
  };

  // Once entered (and not yet chosen) it is just a quiet line, not a card.
  if (st.entered && !st.chosen) {
    return (
      <p className="px-1 text-xs text-stone-500">
        You&apos;re entered to win a date with {EVENT.person}. If it&apos;s you, we&apos;ll contact you directly.{" "}
        <button onClick={withdraw} disabled={busy} className="font-semibold underline hover:text-rose-700">Withdraw</button>
      </p>
    );
  }

  return (
    <section className="rounded-2xl border border-rose-200 bg-white px-5 py-4">
      {st.entered && st.chosen ? (
        <div>
          <p className="font-semibold text-rose-950">You were chosen for the date with {EVENT.person}.</p>
          <p className="text-xs text-stone-500">We&apos;ll reach out to you shortly.</p>
        </div>
      ) : confirming ? (
        <div>
          <p className="font-semibold text-rose-950">Enter to win a date with {EVENT.person}?</p>
          <p className="mt-1 text-sm text-stone-600">Your name will be visible to the people running this event, who will choose one person. If it&apos;s you, they&apos;ll use the phone number or email on your account to reach you. Your picks are never part of this and stay private. You can withdraw any time.</p>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={enter} disabled={busy} className={`${btn} !px-4 !py-1.5 text-sm`}>{busy ? "Entering…" : "Confirm entry"}</button>
            <button onClick={() => setConfirming(false)} className="rounded-xl px-3 text-sm font-semibold text-stone-500 hover:text-rose-700">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-rose-950">Win a date with {EVENT.person}</p>
            <p className="text-xs text-stone-500">Optional event. Enter by Friday, October 30 at 6 PM.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setConfirming(true)} className={`${btn} !px-4 !py-1.5 text-sm`}>Enter</button>
            <button onClick={() => { write(DISMISS, "1"); setHidden(true); }} className="rounded-xl px-3 text-sm font-semibold text-stone-500 hover:text-rose-700">No thanks</button>
          </div>
        </div>
      )}
    </section>
  );
}
