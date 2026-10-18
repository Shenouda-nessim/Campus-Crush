"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shell, Header, useStored, STUDENTS, QUESTIONS, REPLIES, DATE_PLANS,
  WOULD_YOU_RATHER, THIS_OR_THAT, TWO_TRUTHS, answerFor, card, btn,
} from "../lib";

const TWO_DAYS = 48 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");
const ghost = "w-full rounded-xl border border-rose-300 bg-white py-2.5 text-sm font-semibold text-rose-800 hover:bg-pink-50";
const input = "min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-4 py-2.5 outline-none focus:ring-2 focus:ring-pink-400";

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

function Chat({ person, msgs, setMsgs }) {
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const box = useRef(null);
  const first = person.name.split(" ")[0];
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
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" className={input} />
        <button className={`${btn} !px-5`}>Send</button>
      </form>
    </section>
  );
}

// Shared "vibe score": how often you and your match answered the same.
function useScore() {
  return useStored("lumatch_score", { agree: 0, total: 0 });
}

function Quiz({ person, title, items, prefix, onBack, setScore }) {
  const [i, setI] = useState(0);
  const [choice, setChoice] = useState(null);
  const first = person.name.split(" ")[0];
  const done = i >= items.length;
  const item = items[i];
  // Deterministic fake answer: the match agrees with you about 60% of the time.
  const agrees = (i * 7 + person.id.charCodeAt(0)) % 5 < 3;
  const theirs = choice === null ? null : agrees ? choice : 1 - choice;

  const pick = (c) => {
    setChoice(c);
    setScore((s) => ({ agree: s.agree + ((i * 7 + person.id.charCodeAt(0)) % 5 < 3 ? 1 : 0), total: s.total + 1 }));
  };
  const next = () => { setChoice(null); setI((n) => n + 1); };
  const label = (c) => (c === 0 ? item.a : item.b);

  return (
    <section className={card}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">{title}</h2>
        <span className="text-xs text-stone-500">{Math.min(i + 1, items.length)} / {items.length}</span>
      </div>
      {done ? (
        <div className="py-4 text-center">
          <p className="font-semibold">You finished {title}!</p>
          <button onClick={onBack} className={`${btn} mt-4`}>Back to games</button>
        </div>
      ) : (
        <div key={i} className="pop-in">
          {prefix && <p className="mb-3 text-sm text-stone-500">{prefix}</p>}
          <div className="grid gap-2">
            {[0, 1].map((c) => (
              <button key={c} disabled={choice !== null} onClick={() => pick(c)}
                className={`rounded-xl border px-4 py-4 text-left font-semibold transition ${
                  choice === c ? "border-rose-500 bg-rose-500 text-white" : "border-rose-200 bg-white hover:border-rose-400 disabled:hover:border-rose-200"
                }`}>
                {label(c)}
                {choice !== null && theirs === c && <span className="float-right text-xs font-normal opacity-90">{first}&apos;s pick</span>}
              </button>
            ))}
          </div>
          {choice !== null && (
            <div className="pop-in mt-3">
              <div className={`rounded-xl p-3 text-center text-sm font-semibold ${agrees ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-800"}`}>
                {agrees ? `You and ${first} picked the same!` : `${first} picked differently. Ask why!`}
              </div>
              <button onClick={next} className={`${btn} mt-3 w-full`}>Next →</button>
            </div>
          )}
        </div>
      )}
      <button onClick={onBack} className={`${ghost} mt-3`}>Exit game</button>
    </section>
  );
}

function TwoTruths({ person, onBack, setScore }) {
  const rounds = TWO_TRUTHS[person.id] || TWO_TRUTHS.emma;
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState(null);
  const [right, setRight] = useState(0);
  const first = person.name.split(" ")[0];
  const done = i >= rounds.length;
  const r = rounds[i];

  const choose = (g) => {
    setGuess(g);
    if (g === r.lie) setRight((n) => n + 1);
  };

  return (
    <section className={card}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Two Truths and a Lie</h2>
        <span className="text-xs text-stone-500">Round {Math.min(i + 1, rounds.length)} / {rounds.length}</span>
      </div>
      {done ? (
        <div className="py-4 text-center">
          <p className="text-3xl font-bold text-rose-600">{right} / {rounds.length}</p>
          <p className="mt-1 font-semibold">{right === rounds.length ? `You can read ${first} perfectly!` : right === 0 ? `${first} fooled you every time!` : `Not bad. ${first} got you a few times.`}</p>
          <button onClick={onBack} className={`${btn} mt-4`}>Back to games</button>
        </div>
      ) : (
        <div key={i} className="pop-in">
          <p className="mb-3 text-sm text-stone-500">{first} says three things. One is a lie. Which one?</p>
          <div className="grid gap-2">
            {r.s.map((s, idx) => {
              const reveal = guess !== null;
              const style = !reveal ? "border-rose-200 bg-white hover:border-rose-400"
                : idx === r.lie ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                : idx === guess ? "border-rose-500 bg-rose-50" : "border-rose-200 bg-white opacity-70";
              return (
                <button key={idx} disabled={reveal} onClick={() => choose(idx)} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${style}`}>
                  {s}{reveal && idx === r.lie && <span className="float-right text-xs">The lie</span>}
                </button>
              );
            })}
          </div>
          {guess !== null && (
            <div className="pop-in mt-3">
              <div className={`rounded-xl p-3 text-center text-sm font-semibold ${guess === r.lie ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-800"}`}>
                {guess === r.lie ? "You caught the lie!" : `Nope! ${first} fooled you.`}
              </div>
              <button onClick={() => { setGuess(null); setI((n) => n + 1); }} className={`${btn} mt-3 w-full`}>{i === rounds.length - 1 ? "See score" : "Next round →"}</button>
            </div>
          )}
        </div>
      )}
      <button onClick={onBack} className={`${ghost} mt-3`}>Exit game</button>
    </section>
  );
}

function TwentyQuestions({ person, onBack }) {
  const [idx, setIdx] = useStored("lumatch_q_idx", 0);
  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const first = person.name.split(" ")[0];
  const done = idx >= QUESTIONS.length;

  const submit = (e) => { e.preventDefault(); if (text.trim()) setRevealed(true); };
  const next = () => { setText(""); setRevealed(false); setIdx((i) => i + 1); };

  return (
    <section className={card}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">20 Questions</h2>
        <span className="text-xs text-stone-500">{Math.min(idx + 1, 20)} / 20</span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-rose-100">
        <div className="h-full bg-pink-500 transition-all" style={{ width: `${(Math.min(idx, 20) / 20) * 100}%` }} />
      </div>
      {done ? (
        <p className="py-4 text-center font-semibold">You finished all 20 questions! Time to meet in real life.</p>
      ) : (
        <div key={idx} className="pop-in">
          <p className="mb-3 text-lg font-semibold">{QUESTIONS[idx]}</p>
          {!revealed ? (
            <form onSubmit={submit} className="flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer…" className={input} />
              <button className={`${btn} !px-5`}>Reveal</button>
            </form>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl bg-rose-50 p-3 text-sm"><b>You:</b> {text}</div>
              <div className="pop-in rounded-xl bg-rose-100 p-3 text-sm"><b>{first}:</b> {answerFor(person.id, idx)}</div>
              <button onClick={next} className={`${btn} w-full`}>{idx === QUESTIONS.length - 1 ? "Finish" : "Next question →"}</button>
            </div>
          )}
        </div>
      )}
      <button onClick={onBack} className={`${ghost} mt-3`}>Exit game</button>
    </section>
  );
}

function Games({ person }) {
  const [game, setGame] = useState(null);
  const [score, setScore] = useScore();
  const back = () => setGame(null);
  const first = person.name.split(" ")[0];
  const pct = score.total ? Math.round((score.agree / score.total) * 100) : null;

  if (game === "q20") return <TwentyQuestions person={person} onBack={back} />;
  if (game === "truths") return <TwoTruths person={person} onBack={back} setScore={setScore} />;
  if (game === "wyr") return <Quiz person={person} title="Would You Rather" items={WOULD_YOU_RATHER} prefix="Would you rather…" onBack={back} setScore={setScore} />;
  if (game === "tot") return <Quiz person={person} title="This or That" items={THIS_OR_THAT} prefix="Quick, pick one!" onBack={back} setScore={setScore} />;

  const cards = [
    ["wyr", "Would You Rather", "10 tough choices. See where you and " + first + " agree.", "Quick"],
    ["tot", "This or That", "Rapid-fire picks. Build your vibe score.", "Quick"],
    ["truths", "Two Truths and a Lie", "Can you spot " + first + "'s lie?", "Guess"],
    ["q20", "20 Questions", "Deeper get-to-know-you questions, one at a time.", "Deep"],
  ];

  return (
    <div className="space-y-3">
      <section className={`${card} text-center`}>
        <div className="text-xs uppercase tracking-widest text-stone-500">Vibe score with {first}</div>
        <div className="mt-1 text-4xl font-bold tabular-nums text-rose-600">{pct === null ? "--" : `${pct}%`}</div>
        <div className="mx-auto mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-rose-100">
          <div className="h-full bg-pink-500 transition-all duration-500" style={{ width: `${pct ?? 0}%` }} />
        </div>
        <p className="mt-2 text-xs text-stone-500">{pct === null ? "Play a game to find out how well you match." : `Based on ${score.total} answers you shared.`}</p>
      </section>
      {cards.map(([key, name, desc, tag]) => (
        <button key={key} onClick={() => setGame(key)} className={`${card} flex w-full items-center gap-3 text-left transition hover:border-rose-400`}>
          <div className="flex-1">
            <div className="font-bold">{name}</div>
            <div className="text-sm text-stone-500">{desc}</div>
          </div>
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">{tag}</span>
          <span className="text-stone-400">›</span>
        </button>
      ))}
    </div>
  );
}

function Planner({ person, setMsgs, goChat }) {
  const [craving, setCraving] = useState(null);
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const [sent, setSent] = useState(false);
  const first = person.name.split(" ")[0];
  const options = [["food", "Food"], ["fun", "Entertainment"], ["chill", "Chill"], ["outdoors", "Outdoors"]];

  const generate = (key) => {
    setCraving(key); setPlan(null); setSent(false); setLoading(true);
    setTimeout(() => { setPlan(DATE_PLANS[key]); setLoading(false); }, 1400);
  };
  const propose = () => {
    const text = `Want to do this? ${plan.title}:\n${plan.steps.join("\n")}`;
    setMsgs((m) => [...m, { from: "me", text }]);
    setSent(true);
    setTimeout(() => setMsgs((m) => [...m, { from: "them", text: "Yes!! That sounds perfect, I'm in!" }]), 1500);
  };

  return (
    <section className={card}>
      <h2 className="font-bold">AI Date Planner</h2>
      <p className="mb-3 text-xs text-stone-500">Near Lehigh University, Bethlehem PA. What are you craving?</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, label]) => (
          <button key={k} onClick={() => generate(k)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${craving === k ? "border-rose-500 bg-rose-500 text-white" : "border-rose-300 bg-white hover:bg-pink-50"}`}>
            {label}
          </button>
        ))}
      </div>
      {loading && <p className="mt-4 animate-pulse text-sm text-rose-600">Planning something perfect for you and {first}…</p>}
      {plan && (
        <div className="pop-in mt-4 rounded-xl bg-rose-50 p-4">
          <div className="font-bold">{plan.title}</div>
          <ul className="mt-2 space-y-1.5 text-sm">{plan.steps.map((s) => <li key={s}>• {s}</li>)}</ul>
          {sent ? (
            <button onClick={goChat} className={`${btn} mt-3 w-full text-sm`}>Sent. Open chat →</button>
          ) : (
            <button onClick={propose} className={`${btn} mt-3 w-full text-sm`}>Propose to {first}</button>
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
  const [tab, setTab] = useState("chat");

  useEffect(() => {
    if (!userReady || !resultReady) return;
    if (!user) router.replace("/");
    else if (!result?.matched) router.replace("/pick");
  }, [userReady, resultReady, user, result, router]);
  useEffect(() => { if (atReady && result?.matched && !matchedAt) setMatchedAt(Date.now()); }, [atReady, result, matchedAt, setMatchedAt]);

  const person = STUDENTS.find((s) => s.id === result?.id);
  if (!user || !result?.matched || !person || !matchedAt) return null;

  const tabs = [["chat", "Chat"], ["games", "Games"], ["plan", "Date plan"], ["meet", "Meet"]];
  const initials = person.name.split(" ").map((w) => w[0]).join("");

  return (
    <Shell>
      <Header user={user} />
      <div className={card}>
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

      <div className="my-4 grid grid-cols-4 gap-1 rounded-xl bg-rose-200/60 p-1">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded-lg py-2 text-sm font-semibold transition ${tab === k ? "bg-white text-rose-950 shadow-sm" : "text-rose-700 hover:text-rose-950"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "chat" && <Chat person={person} msgs={msgs} setMsgs={setMsgs} />}
      {tab === "games" && <Games person={person} />}
      {tab === "plan" && <Planner person={person} setMsgs={setMsgs} goChat={() => setTab("chat")} />}
      {tab === "meet" && <Swap person={person} />}
    </Shell>
  );
}
