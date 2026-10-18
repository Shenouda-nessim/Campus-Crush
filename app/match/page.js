"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, useStored, STUDENTS, REPLIES, DATE_PLANS, THIS_OR_THAT, card, btn } from "../lib";

const TWO_DAYS = 48 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");
const chip = "rounded-full border border-rose-300 bg-white px-4 py-1.5 text-sm font-medium text-rose-800 transition hover:bg-pink-50";

function Countdown({ start }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, start + TWO_DAYS - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  return (
    <div className="mt-4 rounded-xl bg-rose-950 px-4 py-3 text-white">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-widest text-white/60">Time left to connect</span>
        <span className="pulse-ring rounded-lg bg-white/10 px-3 py-1 font-mono text-lg font-bold tabular-nums">{pad(h)}:{pad(m)}:{pad(s)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-pink-500 transition-all duration-1000" style={{ width: `${(left / TWO_DAYS) * 100}%` }} />
      </div>
    </div>
  );
}

function DatePlanner({ first, onPropose }) {
  const [craving, setCraving] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const options = [["food", "Food"], ["fun", "Entertainment"], ["chill", "Chill"], ["outdoors", "Outdoors"]];

  const generate = (key) => {
    setCraving(key); setPlan(null); setLoading(true);
    setTimeout(() => { setPlan(DATE_PLANS[key]); setLoading(false); }, 1200);
  };

  return (
    <div className="pop-in mt-3 rounded-xl bg-rose-50 p-4">
      <div className="font-bold">AI date idea</div>
      <p className="mb-3 text-xs text-stone-500">Near Lehigh, Bethlehem PA. What are you craving?</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, label]) => (
          <button key={k} onClick={() => generate(k)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${craving === k ? "border-rose-500 bg-rose-500 text-white" : "border-rose-300 bg-white hover:bg-pink-50"}`}>
            {label}
          </button>
        ))}
      </div>
      {loading && <p className="mt-3 animate-pulse text-sm text-rose-600">Planning something for you and {first}…</p>}
      {plan && (
        <div className="pop-in mt-3 rounded-xl bg-white p-3">
          <div className="font-bold">{plan.title}</div>
          <ul className="mt-2 space-y-1.5 text-sm">{plan.steps.map((s) => <li key={s}>• {s}</li>)}</ul>
          <button onClick={() => onPropose(plan)} className={`${btn} mt-3 w-full text-sm`}>Send to {first}</button>
        </div>
      )}
    </div>
  );
}

function Chat({ person, msgs, setMsgs }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const box = useRef(null);
  const first = person.name.split(" ")[0];
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, typing]);

  const reply = (t, delay = 1000 + Math.random() * 1000) => {
    setTyping(true);
    setTimeout(() => {
      setMsgs((m) => [...m, { from: "them", text: typeof t === "function" ? t(m) : t }]);
      setTyping(false);
    }, delay);
  };
  const send = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    setMsgs((m) => [...m, { from: "me", text: t }]);
    reply((m) => REPLIES[m.filter((x) => x.from === "them").length % REPLIES.length]);
  };
  const icebreaker = () => {
    const used = msgs.filter((m) => m.icebreaker).length;
    const pair = THIS_OR_THAT[used % THIS_OR_THAT.length];
    setMsgs((m) => [...m, { from: "me", icebreaker: true, text: `This or that: ${pair.a} or ${pair.b}?` }]);
    const mine = (used + person.id.length) % 2 === 0 ? pair.a : pair.b;
    reply(`${mine}, always. You?`);
  };
  const propose = (plan) => {
    setMsgs((m) => [...m, { from: "me", text: `Want to do this? ${plan.title}:\n${plan.steps.join("\n")}` }]);
    setPlanOpen(false);
    reply("Yes!! That sounds perfect, I'm in!", 1500);
  };

  return (
    <section className={card}>
      <div ref={box} className="h-80 space-y-2 overflow-y-auto rounded-xl bg-rose-50 p-3">
        {msgs.length === 0 && <p className="pt-24 text-center text-sm text-stone-400">Say hi to {first}!</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`pop-in flex whitespace-pre-line ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            <span className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.from === "me" ? "bg-gradient-to-r from-pink-500 to-rose-500 text-white" : "border border-rose-200 bg-white text-rose-900"}`}>
              {m.text}
            </span>
          </div>
        ))}
        {typing && <div className="text-xs text-stone-500">{first} is typing…</div>}
      </div>
      <div className="mt-3 flex gap-2">
        <button onClick={icebreaker} className={chip}>Icebreaker</button>
        <button onClick={() => setPlanOpen((o) => !o)} className={`${chip} ${planOpen ? "!border-rose-500 !bg-rose-500 !text-white" : ""}`}>Plan a date</button>
      </div>
      {planOpen && <DatePlanner first={first} onPropose={propose} />}
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…"
          className="min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-4 py-2.5 outline-none focus:ring-2 focus:ring-pink-400"
        />
        <button className={`${btn} !px-5`}>Send</button>
      </form>
    </section>
  );
}

function Swap({ person }) {
  const [state, setState] = useStored("lumatch_swap", "idle");
  const first = person.name.split(" ")[0];
  const click = () => {
    setState("waiting");
    setTimeout(() => setState("done"), 1500);
  };
  return (
    <section className={`${card} mt-4 text-center`}>
      <h2 className="font-bold">Ready to meet?</h2>
      <p className="mb-4 mt-1 text-sm text-stone-500">When you both agree, you&apos;ll swap numbers.</p>
      {state === "idle" && <button onClick={click} className={`${btn} w-full`}>Swap numbers</button>}
      {state === "waiting" && <p className="animate-pulse text-rose-600">Waiting for {first} to agree…</p>}
      {state === "done" && (
        <div className="pop-in space-y-2">
          <div className="rounded-xl bg-rose-50 p-3 text-sm">You: <b>(484) 555-0100</b></div>
          <div className="rounded-xl bg-rose-100 p-3 text-sm">{first}: <b>{person.phone}</b></div>
          <p className="pt-2 text-xl font-extrabold text-rose-600">Now go meet in real life!</p>
        </div>
      )}
    </section>
  );
}

export default function Match() {
  const router = useRouter();
  const [user, , userReady] = useStored("lumatch_user", null);
  const [result, , resultReady] = useStored("lumatch_result", null);
  const [matchedAt, setMatchedAt, atReady] = useStored("lumatch_matched_at", null);
  const [msgs, setMsgs] = useStored("lumatch_chat", []);

  useEffect(() => {
    if (!userReady || !resultReady) return;
    if (!user) router.replace("/");
    else if (!result?.matched) router.replace("/pick");
  }, [userReady, resultReady, user, result, router]);
  useEffect(() => { if (atReady && result?.matched && !matchedAt) setMatchedAt(Date.now()); }, [atReady, result, matchedAt, setMatchedAt]);

  const person = STUDENTS.find((s) => s.id === result?.id);
  if (!user || !result?.matched || !person || !matchedAt) return null;

  const initials = person.name.split(" ").map((w) => w[0]).join("");

  return (
    <Shell>
      <Header user={user} />
      <div className={`${card} mb-4`}>
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-950 text-lg font-bold text-white">{initials}</div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-pink-500">It&apos;s a match</div>
            <h1 className="text-xl font-bold">{person.name}</h1>
            <div className="text-sm text-stone-500">{person.year}</div>
          </div>
        </div>
        <Countdown start={matchedAt} />
      </div>
      <Chat person={person} msgs={msgs} setMsgs={setMsgs} />
      <Swap person={person} />
    </Shell>
  );
}
