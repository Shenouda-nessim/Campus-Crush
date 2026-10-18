"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, useStored, STUDENTS, QUESTIONS, REPLIES, DATE_PLANS, answerFor, card, btn } from "../lib";

const TWO_DAYS = 48 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");

function Countdown({ start }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, start + TWO_DAYS - now);
  const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
  const pct = (left / TWO_DAYS) * 100;
  return (
    <div className="mb-5 rounded-3xl bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-500 p-5 text-center text-white shadow-lg">
      <div className="text-xs uppercase tracking-widest opacity-90">Time left to connect</div>
      <div className="pulse-ring mx-auto my-3 w-fit rounded-2xl bg-white/20 px-6 py-3 font-mono text-4xl font-bold tabular-nums">
        {pad(h)}:{pad(m)}:{pad(s)}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/30">
        <div className="h-full rounded-full bg-white transition-all duration-1000" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Planner({ person, setMsgs }) {
  const [craving, setCraving] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const [sent, setSent] = useState(false);
  const first = person.name.split(" ")[0];
  const options = [["food", "🌮 Food"], ["fun", "🎮 Entertainment"], ["chill", "☕ Chill"], ["outdoors", "🌲 Outdoors"]];

  const generate = (key) => {
    setCraving(key); setPlan(null); setSent(false); setLoading(true);
    setTimeout(() => { setPlan(DATE_PLANS[key]); setLoading(false); }, 1400);
  };
  const propose = () => {
    const text = `Want to do this? ${plan.title}:\n${plan.steps.join("\n")}`;
    setMsgs((m) => [...m, { from: "me", text }]);
    setSent(true);
    setTimeout(() => setMsgs((m) => [...m, { from: "them", text: "Yes!! That sounds perfect 😍 I'm in!" }]), 1500);
  };

  return (
    <section className={`${card} mb-5`}>
      <h2 className="font-bold">✨ AI Date Planner</h2>
      <p className="mb-3 text-xs text-rose-600">📍 Near Lehigh University, Bethlehem PA · What are you craving?</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, label]) => (
          <button key={k} onClick={() => generate(k)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${craving === k ? "border-rose-500 bg-rose-500 text-white" : "border-rose-300 bg-white hover:bg-pink-50"}`}>
            {label}
          </button>
        ))}
      </div>
      {loading && <p className="mt-4 animate-pulse text-sm text-rose-600">Planning something perfect for you and {first}… ✨</p>}
      {plan && (
        <div className="pop-in mt-4 rounded-2xl bg-pink-50 p-4">
          <div className="font-bold">{plan.title}</div>
          <ul className="mt-2 space-y-1 text-sm">{plan.steps.map((s) => <li key={s}>• {s}</li>)}</ul>
          <button onClick={propose} disabled={sent} className={`${btn} mt-3 text-sm`}>{sent ? "Sent in chat ✓" : `Propose to ${first} 💌`}</button>
        </div>
      )}
    </section>
  );
}

function Chat({ person, msgs, setMsgs }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const box = useRef(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, typing]);

  const send = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    setMsgs((m) => [...m, { from: "me", text: t }]);
    setTyping(true);
    setTimeout(() => {
      setMsgs((m) => {
        const replies = m.filter((x) => x.from === "them").length;
        return [...m, { from: "them", text: REPLIES[replies % REPLIES.length] }];
      });
      setTyping(false);
    }, 1000 + Math.random() * 1000);
  };

  return (
    <section className={`${card} mb-5`}>
      <h2 className="mb-3 font-bold">💬 Chat with {person.name.split(" ")[0]}</h2>
      <div ref={box} className="h-64 space-y-2 overflow-y-auto rounded-2xl bg-pink-50/70 p-3">
        {msgs.length === 0 && <p className="pt-20 text-center text-sm text-rose-400">Say hi! 👋</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`pop-in whitespace-pre-line flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            <span className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.from === "me" ? "bg-gradient-to-r from-pink-500 to-rose-500 text-white" : "bg-white text-rose-900 shadow"}`}>
              {m.text}
            </span>
          </div>
        ))}
        {typing && <div className="text-xs text-rose-500">{person.name.split(" ")[0]} is typing…</div>}
      </div>
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…"
          className="min-w-0 flex-1 rounded-full border border-rose-200 bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-pink-400"
        />
        <button className={`${btn} !px-4`}>Send</button>
      </form>
    </section>
  );
}

function Game({ person }) {
  const [idx, setIdx] = useStored("lumatch_q_idx", 0);
  const [answers, setAnswers] = useStored("lumatch_answers", []);
  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const first = person.name.split(" ")[0];
  const done = idx >= QUESTIONS.length;

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setAnswers((a) => [...a, text.trim()]);
    setRevealed(true);
  };
  const next = () => { setText(""); setRevealed(false); setIdx((i) => i + 1); };

  return (
    <section className={`${card} mb-5`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">🎲 20 Questions</h2>
        <span className="text-xs text-rose-600">{Math.min(idx + 1, 20)} / 20</span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-rose-100">
        <div className="h-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all" style={{ width: `${(Math.min(idx, 20) / 20) * 100}%` }} />
      </div>
      {done ? (
        <p className="py-6 text-center font-semibold">🎉 You finished all 20 questions! Time to meet in real life.</p>
      ) : (
        <div key={idx} className="pop-in">
          <p className="mb-3 text-lg font-semibold">{QUESTIONS[idx]}</p>
          {!revealed ? (
            <form onSubmit={submit} className="flex gap-2">
              <input
                value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer…"
                className="min-w-0 flex-1 rounded-full border border-rose-200 bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-pink-400"
              />
              <button className={`${btn} !px-4`}>Reveal</button>
            </form>
          ) : (
            <div className="space-y-2">
              <div className="rounded-2xl bg-pink-50 p-3 text-sm"><b>You:</b> {text}</div>
              <div className="pop-in rounded-2xl bg-rose-100 p-3 text-sm"><b>{first}:</b> {answerFor(person.id, idx)}</div>
              <button onClick={next} className={`${btn} mt-1`}>{idx === QUESTIONS.length - 1 ? "Finish" : "Next question →"}</button>
            </div>
          )}
        </div>
      )}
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
    <section className={`${card} text-center`}>
      <h2 className="mb-3 font-bold">📱 Swap numbers</h2>
      {state === "idle" && <button onClick={click} className={btn}>Swap numbers</button>}
      {state === "waiting" && <p className="animate-pulse text-rose-600">Waiting for {first} to agree… 💓</p>}
      {state === "done" && (
        <div className="pop-in space-y-2">
          <div className="rounded-2xl bg-pink-50 p-3 text-sm">You: <b>(484) 555-0100</b></div>
          <div className="rounded-2xl bg-rose-100 p-3 text-sm">{first}: <b>{person.phone}</b></div>
          <p className="pt-2 text-xl font-extrabold text-rose-600">Now go meet in real life! 🎉</p>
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

  return (
    <Shell wide>
      <Header user={user} />
      <div className="mb-4 text-center">
        <div className="heartbeat text-5xl">💘</div>
        <h1 className="text-2xl font-extrabold">You matched with {person.name}!</h1>
        <p className="text-sm text-rose-700">{person.year}</p>
      </div>
      <Countdown start={matchedAt} />
      <Chat person={person} msgs={msgs} setMsgs={setMsgs} />
      <Planner person={person} setMsgs={setMsgs} />
      <Game person={person} />
      <Swap person={person} />
    </Shell>
  );
}
