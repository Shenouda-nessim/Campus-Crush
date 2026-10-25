"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Header, card, btn, ghost, field } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import { blockMatch, getMatch, reportMatch, shareContact, unmatchMatch, useAuth } from "../firebase";

const pad = (n) => String(n).padStart(2, "0");

function Countdown({ expiresAt, total }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, expiresAt - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="mt-4 rounded-xl bg-rose-950 px-4 py-3 text-white">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-widest text-white/60">Match closes in</span>
        <span className="pulse-ring rounded-lg bg-white/10 px-3 py-1 font-mono text-lg font-bold tabular-nums">{pad(h)}:{pad(m)}:{pad(s)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-pink-500 transition-all duration-1000" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      </div>
    </div>
  );
}

function Safety({ first, onBlocked }) {
  const [mode, setMode] = useState(null); // unmatch | block | report | done
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const block = async () => {
    setBusy(true); setError("");
    try { await blockMatch(); onBlocked(); } catch { setError("Something went wrong. Please try again."); setBusy(false); }
  };
  const unmatch = async () => {
    setBusy(true); setError("");
    try { await unmatchMatch(); onBlocked(); } catch { setError("Something went wrong. Please try again."); setBusy(false); }
  };
  const report = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return setError("Tell us briefly what happened.");
    setBusy(true); setError("");
    try { await reportMatch(reason.trim()); setMode("done"); } catch { setError("Something went wrong. Please try again."); }
    setBusy(false);
  };

  return (
    <section className="text-center text-xs text-stone-500">
      {mode === null && (
        <div className="flex justify-center gap-4">
          <button onClick={() => setMode("unmatch")} className="underline">Unmatch</button>
          <button onClick={() => setMode("block")} className="underline">Block</button>
          <button onClick={() => setMode("report")} className="underline">Report</button>
        </div>
      )}
      {mode === "unmatch" && (
        <div className={`${card} text-sm`}>
          <p className="font-semibold text-rose-950">Unmatch {first}?</p>
          <p className="mt-1 text-stone-600">The match ends for both of you. {first} isn&apos;t told why. You aren&apos;t blocked from each other, so you could match again if you both pick each other later.</p>
          {error && <p className="mt-2 text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => setMode(null)} className={ghost}>Cancel</button>
            <button onClick={unmatch} disabled={busy} className="w-full rounded-xl bg-rose-950 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "…" : "Unmatch"}</button>
          </div>
        </div>
      )}
      {mode === "block" && (
        <div className={`${card} text-sm`}>
          <p className="font-semibold text-rose-950">Block {first}?</p>
          <p className="mt-1 text-stone-600">The match ends and you won&apos;t match with {first} again. {first} isn&apos;t told. You can unblock them any time from the bottom of your home screen.</p>
          {error && <p className="mt-2 text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => setMode(null)} className={ghost}>Cancel</button>
            <button onClick={block} disabled={busy} className="w-full rounded-xl bg-rose-950 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "…" : "Block"}</button>
          </div>
        </div>
      )}
      {mode === "report" && (
        <form onSubmit={report} className={`${card} space-y-2 text-left text-sm`}>
          <p className="font-semibold text-rose-950">Report {first}</p>
          <p className="text-stone-600">For a fake account, harassment, or anything that made you feel unsafe.</p>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="What happened?" className={field} />
          {error && <p className="text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode(null)} className={ghost}>Cancel</button>
            <button disabled={busy} className={`${btn} w-full !py-2.5 text-sm`}>{busy ? "Sending…" : "Send report"}</button>
          </div>
        </form>
      )}
      {mode === "done" && <p className="text-sm text-stone-600">Thanks. We&apos;ll look into it. You can still unmatch or block anytime.</p>}
      <p className="mt-3 text-[11px] text-stone-400">Meet in a public place and tell a friend where you&apos;re going.</p>
    </section>
  );
}

function ContactList({ c, links = false }) {
  if (!c) return null;
  const item = (label, text, href) => (
    <div key={label} className="flex gap-2">
      <span className="w-20 shrink-0 text-stone-500">{label}</span>
      {links && href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-rose-700 underline">{text}</a> : <b className="break-all">{text}</b>}
    </div>
  );
  return (
    <div className="space-y-1">
      {c.phone && item("Phone", c.phone, "tel:" + c.phone)}
      {c.instagram && item("Instagram", "@" + c.instagram, "https://instagram.com/" + encodeURIComponent(c.instagram))}
      {c.snapchat && item("Snapchat", c.snapchat, "https://www.snapchat.com/add/" + encodeURIComponent(c.snapchat))}
    </div>
  );
}

function ShareContact({ first, onShare, busy }) {
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [snapchat, setSnapchat] = useState("");
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (!phone.trim() && !instagram.trim() && !snapchat.trim()) return setError("Add at least one way to reach you.");
    setError("");
    onShare({ phone, instagram, snapchat });
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number (optional)" autoComplete="tel" className={field} />
      <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="Instagram username (optional)" autoComplete="off" autoCapitalize="none" className={field} />
      <input value={snapchat} onChange={(e) => setSnapchat(e.target.value)} placeholder="Snapchat username (optional)" autoComplete="off" autoCapitalize="none" className={field} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={btn + " w-full"}>{busy ? "Sharing…" : "Share with " + first}</button>
    </form>
  );
}

export default function Match() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [data, setData] = useState(undefined); // { match, swap }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  // Keep the match fresh: it disappears for both people when its time is up.
  useEffect(() => {
    if (!user?.hasProfile) return;
    let live = true;
    const load = () => getMatch().then((d) => {
      if (!live) return;
      if (!d.match) router.replace("/pick");
      else setData(d);
    }).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => { live = false; clearInterval(t); };
  }, [user, router]);

  const share = async (contact) => {
    setBusy(true); setError("");
    try { setData(await shareContact(contact)); }
    catch (e) { setError(e?.code === "bad-contact" ? "Check what you entered: a phone number, an Instagram username, or a Snapchat username." : "Something went wrong. Please try again."); }
    setBusy(false);
  };

  if (!ready || !user?.hasProfile || !data?.match) return null;

  const { match, swap: sw } = data;
  const first = match.partnerName.split(" ")[0];
  const initials = match.partnerName.split(" ").map((w) => w[0]).join("").slice(0, 2);
  const total = match.expiresAt - match.createdAt;

  return (
    <Shell>
      <Header />
      <Link href="/pick" className="mb-3 inline-block text-sm font-semibold text-stone-500 hover:text-rose-700">&larr; Back to my picks</Link>
      <div className="space-y-4">
        <div className={card}>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-950 text-lg font-bold text-white">{initials}</div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">It&apos;s a match</div>
              <h1 className="text-xl font-bold">{match.partnerName}</h1>
            </div>
          </div>
          <Countdown expiresAt={match.expiresAt} total={total} />
          <p className="mt-3 text-xs text-stone-500">When the time is up, this match is removed from the app. Share your contact details before then.</p>
        </div>

        <section className={card}>
          <h2 className="font-bold">Connect with {first}</h2>
          <p className="mb-4 mt-1 text-sm text-stone-500">Choose what to share: a phone number, Instagram, Snapchat, or any mix. {first} sees it only after you both share, and it's deleted when the match ends.</p>
          {sw.status === "none" && <ShareContact first={first} onShare={share} busy={busy} />}
          {sw.status === "waiting" && (
            <div>
              <p className="animate-pulse text-rose-600">Waiting for {first} to share…</p>
              <div className="mt-1 text-xs text-stone-500">You shared: <ContactList c={sw.mine} /></div>
            </div>
          )}
          {sw.status === "both" && (
            <div className="pop-in space-y-2">
              <div className="rounded-xl bg-rose-50 p-3 text-sm"><div className="mb-1 text-xs uppercase tracking-widest text-stone-500">You shared</div><ContactList c={sw.mine} /></div>
              <div className="rounded-xl bg-rose-100 p-3 text-sm"><div className="mb-1 text-xs uppercase tracking-widest text-stone-500">{first} shared</div><ContactList c={sw.theirs} links /></div>
              <p className="pt-2 text-center text-xl font-extrabold text-rose-600">Message them, or meet up.</p>
            </div>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </section>

        <Safety first={first} onBlocked={() => router.replace("/pick")} />
      </div>
      <DeleteAccount />
    </Shell>
  );
}
