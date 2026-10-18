"use client";
import { useEffect, useState } from "react";

export const STUDENTS = [
  { id: "emma", name: "Emma Carter", year: "Junior", major: "Psychology", emoji: "🦋", phone: "(610) 555-0142" },
  { id: "noah", name: "Noah Patel", year: "Senior", major: "Computer Science", emoji: "🎸", phone: "(484) 555-0187" },
  { id: "olivia", name: "Olivia Nguyen", year: "Sophomore", major: "Biology", emoji: "🌸", phone: "(215) 555-0119" },
  { id: "liam", name: "Liam Johnson", year: "Freshman", major: "Mechanical Engineering", emoji: "🏀", phone: "(610) 555-0166" },
  { id: "ava", name: "Ava Martinez", year: "Junior", major: "Journalism", emoji: "📸", phone: "(267) 555-0173" },
  { id: "ethan", name: "Ethan Brooks", year: "Senior", major: "Finance", emoji: "📈", phone: "(484) 555-0128" },
  { id: "mia", name: "Mia Thompson", year: "Sophomore", major: "Art & Architecture", emoji: "🎨", phone: "(610) 555-0151" },
  { id: "jack", name: "Jack Rivera", year: "Junior", major: "Environmental Science", emoji: "🌲", phone: "(215) 555-0194" },
  { id: "sophia", name: "Sophia Kim", year: "Senior", major: "Chemical Engineering", emoji: "🧪", phone: "(610) 555-0135" },
  { id: "lucas", name: "Lucas Romano", year: "Sophomore", major: "Economics", emoji: "⚽", phone: "(484) 555-0121" },
  { id: "chloe", name: "Chloe Anderson", year: "Freshman", major: "Music", emoji: "🎻", phone: "(267) 555-0158" },
  { id: "mason", name: "Mason Davis", year: "Junior", major: "Political Science", emoji: "🗳️", phone: "(215) 555-0137" },
  { id: "zoe", name: "Zoe Williams", year: "Senior", major: "Neuroscience", emoji: "🧠", phone: "(610) 555-0183" },
  { id: "ryan", name: "Ryan O'Connor", year: "Sophomore", major: "Business", emoji: "🍕", phone: "(484) 555-0112" },
  { id: "priya", name: "Priya Shah", year: "Junior", major: "Data Science", emoji: "📊", phone: "(267) 555-0146" },
  { id: "tyler", name: "Tyler Green", year: "Freshman", major: "Physics", emoji: "🚀", phone: "(610) 555-0177" },
];

// Fake "AI" date plans (swap for a real LLM call later). {first} is filled in at runtime.
export const DATE_PLANS = {
  food: {
    title: "Taco crawl + dessert on South Side",
    steps: ["6:00 PM — Tacos at a cozy spot on Third Street (about 10 min from campus)", "7:15 PM — Walk across the Hill-to-Hill Bridge for the skyline view", "8:00 PM — Split a dessert at a local bakery and swap 20 Questions answers"],
  },
  fun: {
    title: "Arcade + mini-golf night",
    steps: ["6:30 PM — Arcade showdown, loser buys the snacks", "7:30 PM — Mini-golf (trash talk encouraged)", "8:30 PM — Hot chocolate and a debrief of who really won"],
  },
  chill: {
    title: "Coffee + campus sunset walk",
    steps: ["4:30 PM — Coffee on Main Street, low pressure and easy to extend", "5:30 PM — Sunset walk up the Rathbone hill", "6:15 PM — Grab a slice and see where the night goes"],
  },
  outdoors: {
    title: "Sunset hike at the Monocacy Nature Center",
    steps: ["4:00 PM — Pack snacks and a thermos of something warm", "4:30 PM — Easy loop trail, great photo spots", "6:00 PM — Hot cider afterwards and share your favorite trail songs"],
  },
};

// These two fake users already picked the logged-in user.
export const PICKED_YOU = ["emma", "noah"];

export const QUESTIONS = [
  "What's your go-to karaoke song?",
  "What's the best meal you've ever had?",
  "If you could teleport anywhere right now, where would you go?",
  "What's a small thing that instantly makes your day better?",
  "Which spot on campus is your favorite?",
  "What's your most irrational fear?",
  "What was your first concert?",
  "Coffee, tea, or something else entirely?",
  "What's a hobby you'd love to pick up?",
  "What's the last thing that made you laugh out loud?",
  "Early bird or night owl?",
  "What's your guilty-pleasure show?",
  "What superpower would you choose?",
  "What's the best advice you've ever received?",
  "Mountains or beach?",
  "What's your dream job (no limits)?",
  "What's one thing on your bucket list?",
  "What's your favorite way to spend a rainy day?",
  "What's a song you never skip?",
  "What would your perfect first hangout look like?",
];

const ANSWERS = {
  emma: [
    "'Dancing Queen', no contest 💃", "Fresh pasta in a tiny restaurant in Philly 🍝", "Santorini! Sunsets and cats.",
    "A perfectly timed iced latte ☕", "The Zoellner Arts Center lawn", "Moths. Absolutely terrifying.", "Taylor Swift, 8th grade 💖",
    "Matcha latte, always", "Pottery! I keep saying I'll sign up.", "My roommate's impression of our professor 😂", "Night owl, 100%",
    "Love Is Blind. Don't judge me.", "Teleportation, obviously", "\"Done is better than perfect.\"", "Beach, bare feet required 🌊",
    "Running a little bookstore-café", "See the northern lights", "Blanket fort, tea, and a good movie", "'Electric Feel' by MGMT",
    "Coffee, a walk through town, and then wherever the conversation goes ✨",
  ],
  noah: [
    "'Mr. Brightside' (loudly, off-key) 🎤", "My grandma's dumplings, no question 🥟", "Tokyo. Arcades and ramen.",
    "Finding a bug fix at 2am 😅", "The top of the Rathbone steps at sunset", "Deep water. Nope.", "Vampire Weekend, junior year of high school",
    "Cold brew, black", "Learning to surf 🏄", "A meme my friend sent me during lecture", "Night owl, my best code happens at midnight",
    "The Great British Bake Off 🍰", "Flying, so I can skip airports", "\"Ask the question, even if it feels dumb.\"", "Mountains. Hiking > sunbathing.",
    "Building a game studio with my friends", "Hike the Appalachian Trail", "Cooking something new and playing guitar 🎸", "'Space Song' by Beach House",
    "Grab tacos and go explore somewhere neither of us has been 🌮",
  ],
};
export const answerFor = (id, i) => (ANSWERS[id] || ANSWERS.emma)[i];

export const WOULD_YOU_RATHER = [
  { a: "Travel the world for a year", b: "Own your dream home" },
  { a: "Never use social media again", b: "Never watch another movie" },
  { a: "Be able to fly", b: "Be able to read minds" },
  { a: "Live in the mountains", b: "Live by the beach" },
  { a: "Always be 10 minutes early", b: "Always be 20 minutes late" },
  { a: "Have an unlimited food budget", b: "Have an unlimited travel budget" },
  { a: "Go to a huge concert", b: "Have a quiet night in" },
  { a: "Relive your best day", b: "See your future" },
  { a: "Only eat sweet food forever", b: "Only eat salty food forever" },
  { a: "Be famous", b: "Be a genius nobody knows" },
];

export const THIS_OR_THAT = [
  { a: "Coffee", b: "Tea" }, { a: "Cats", b: "Dogs" }, { a: "Early bird", b: "Night owl" },
  { a: "Sweet", b: "Salty" }, { a: "Beach", b: "Mountains" }, { a: "Texting", b: "Calling" },
  { a: "Pizza", b: "Tacos" }, { a: "Summer", b: "Winter" }, { a: "Movies", b: "Live music" },
  { a: "Plan everything", b: "Go with the flow" }, { a: "Library", b: "Coffee shop" }, { a: "Sunrise", b: "Sunset" },
];

// Each round: three statements and the index of the lie.
export const TWO_TRUTHS = {
  emma: [
    { s: ["I've been to 12 different countries.", "I once met a celebrity at a coffee shop.", "I can juggle three tennis balls."], lie: 0 },
    { s: ["I've never broken a bone.", "I've seen the same movie 15 times.", "I was a lifeguard for two summers."], lie: 2 },
    { s: ["I can speak three languages.", "I've run a 10K.", "I make a mean pancake stack."], lie: 0 },
  ],
  noah: [
    { s: ["I built my first website at age 11.", "I've never been on a plane.", "I can solve a Rubik's cube."], lie: 1 },
    { s: ["I once won a pie-eating contest.", "I play three instruments.", "I've met my favorite band."], lie: 2 },
    { s: ["I've camped in the snow.", "I'm afraid of butterflies.", "I stayed up 36 hours for a hackathon."], lie: 1 },
  ],
};

export const REPLIES = [
  "Hey!! I'm so happy we matched 😊",
  "Haha, that made me smile 💕",
  "Okay I love that. Tell me more!",
  "Wait, same! We have to talk about this in person.",
  "You seem really fun, not gonna lie ✨",
  "Ha, honestly I was nervous to message first. Glad you did!",
  "Ooh good one. Have you tried the 20 Questions game below?",
  "That's so sweet. Coffee sometime this week? ☕",
];

// Tiny localStorage-backed state hook. `ready` is false until the client has read storage.
export function useStored(key, initial) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, [key]);
  const set = (next) => {
    setValue((prev) => {
      const v = typeof next === "function" ? next(prev) : next;
      try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
      return v;
    });
  };
  return [value, set, ready];
}

export function Shell({ children, wide }) {
  return (
    <div className="min-h-screen bg-rose-100 text-rose-950 md:min-h-full">
      <div className="mx-auto w-full max-w-md px-4 py-6">{children}</div>
    </div>
  );
}

export function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-[0.25em] text-rose-950 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-[0.9em] w-[0.9em] text-pink-500" fill="currentColor" aria-hidden="true">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.2 2.4h3.6C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" />
      </svg>
      LUMATCH
    </span>
  );
}

export function Header({ user }) {
  return (
    <header className="mb-5 flex items-center justify-between">
      <Logo className="text-2xl" />
      <div className="flex items-center gap-2">
        {user && <span className="hidden text-xs text-rose-700 sm:inline">{user.email}</span>}
        <ResetButton />
      </div>
    </header>
  );
}

export function ResetButton() {
  return (
    <button
      onClick={() => { localStorage.clear(); window.location.href = "/"; }}
      className="rounded-full border border-rose-300 bg-white/60 px-3 py-1 text-xs text-rose-700 hover:bg-white"
    >
      Reset demo
    </button>
  );
}

export const card = "rounded-2xl bg-white p-5 border border-rose-200 shadow-sm";
export const btn =
  "rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:hover:scale-100";
