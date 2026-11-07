import Link from "next/link";
import { Shell, Logo, card } from "../lib";
import { BRAND } from "../brand";
import { EVENT } from "../event/config";

export const metadata = { title: `Privacy Policy | ${BRAND}` };

const sections = [
  ["What we collect", `Your name and @lehigh.edu email. The people you pick (see below), your match results, and which friend’s link you joined with. If you turn on notifications, we also keep a technical address for that device so we can send them. We do not collect photos or profile details.`],
  ["Your picks are private", `We never tell anyone who you picked. If a pick isn't mutual, the other person is never told. The name you type for someone you pick is stored encrypted and is only ever shown back to you, so your list looks the same on every device. We do not use it for anything else, and we do not show it to anyone, including the organizers of any event. The organizers can see anonymous totals and patterns, such as how many people made picks and how many picks were mutual, with made-up numbers that change every time and never a name or email. To check for a mutual pick, the name and email you enter are also turned into one-way scrambled fingerprints. There is no list or search of members. When you type one specific full name, the pick form may quietly change if that person is on the app (for example, the email invite option goes away because they'll be notified in the app), and we limit how many names you can check each day.`],
  ["Anonymous notes", `If you choose to send an anonymous note, we use the email you type to send one short message saying someone connected with them, plus a short hint if the sender wrote one (we do not save the hint). It never says who it's from. We keep a scrambled fingerprint so the same person can't send the same address twice and no one is flooded with notes, and we stop if they unsubscribe. We also keep the address itself, encrypted and not linked to whoever sent the note, for up to 30 days so the organizers can send that person one follow-up reminder if they haven't joined. It is deleted as soon as they join or unsubscribe, and at the latest after 30 days.`],
  ...(EVENT.on ? [["Special events", `From time to time we run optional events, like a date prize. Entering is a separate, optional step and never uses your picks, which stay private. If you enter, the organizers can see your name, and if you are chosen, the email on your account so they can reach you. You can withdraw any time, and entries are deleted within a week after the event ends.`]] : []),
  ["Matches and sharing contact details", `If two people pick each other, they get a match that lasts 48 hours, and then it is removed from the app. If you match, you can choose to share a phone number, an Instagram username and/or a Snapchat username with that one person. They only see it once you have both shared, it is kept only on the match, and it is deleted when the match ends. If you block someone, we keep their name so you can see and undo the block; only you can see that list, and it is deleted with your account.`],
  ["How we use your information", `To verify you are a Lehigh student, run the matching, email you sign-in codes and match alerts, and, only if both people choose to, let matched users share contact details.`],
  ["Emails and unsubscribing", `Sign-in codes are required to use the app. If someone picks you, we show you an alert in the app (and send a notification if you turned them on) saying someone did, never who. You get at most 10 a day, and we delete them after 30 days. If you add a hint when you pick someone, we keep it with your pick, so they can read it if they are a member, until you remove the pick or delete your account. If you ask someone who picked you for a hint, we pass your request, and any question you write, to that person only. They can reply with yes/no answers or a short line. Neither side sees the other's name, and we delete hint replies after 30 days. Match alerts and anonymous notes include an unsubscribe link, and we honor it right away. Now and then the organizers may also email members a short reminder, such as a nudge to pick someone or a note that someone picked them (never who), at most one a week, each with an unsubscribe link.`],
  ["Analytics", `We count visits to this site and which steps people reach, using privacy-friendly tools that do not use cookies or store anything that identifies you.`],
  ["We do not sell your data", `We do not sell your personal information or use it for advertising. We use service providers (such as hosting, sign-in and email providers) only to operate ${BRAND}.`],
  ["Storage and security", `We use reasonable measures to protect your information, but no system is perfectly secure. Only our server can read the database; nothing is open to the public. We keep your data while your account is active.`],
  ["Your choices", `You can delete your account at any time with the "Delete my account" button in the app. That permanently removes your profile, your picks, your matches and your sign-in. You can also email us to ask what we hold about you.`],
  ["Age", `${BRAND} is only for people 18 or older. If we learn that someone under 18 has signed up, we will delete the account.`],
  ["Not affiliated with Lehigh University", `${BRAND} is an independent project. It is not run, endorsed or supported by Lehigh University.`],
  ["Changes and contact", `We may update this policy and will change the date below when we do. Questions or requests? Contact us at campuscrushhhh@gmail.com.`],
];

export default function Privacy() {
  return (
    <Shell size="prose">
      <Link href="/" className="mb-4 inline-block text-sm text-stone-500 underline">← Back</Link>
      <div className={card}>
        <Logo className="text-lg" />
        <h1 className="mt-3 text-2xl font-bold">Privacy Policy</h1>
        <p className="mb-4 text-xs text-stone-500">Last updated: October 2026</p>
        <div className="space-y-4 text-sm leading-relaxed text-rose-900">
          {sections.map(([h, t], i) => (
            <section key={h}>
              <h2 className="font-bold">{i + 1}. {h}</h2>
              <p className="text-stone-700">{t}</p>
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}
