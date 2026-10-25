import Link from "next/link";
import { Shell, Logo, card } from "../lib";
import { BRAND } from "../brand";
import { EVENT } from "../event/config";

export const metadata = { title: `Terms of Service | ${BRAND}` };

const sections = [
  ["Who can use " + BRAND, `${BRAND} is for current Lehigh University students who are 18 or older and have a verified @lehigh.edu email. You may only create one account, and you must give your real name and accurate information. Pretending to be another person is not allowed.`],
  ["How it works", `You can pick up to 5 people at a time, and add up to 7 new picks per week. Your picks stay saved until you remove them. If two people have picked each other, they get a match right away. You can only have one match at a time, and while you're matched your other picks are put on hold until it ends. A match lasts 48 hours and is then removed. Matches are not guaranteed, and we make no promise that you will match with anyone.`],
  ...(EVENT.on ? [["Events", `Optional events, such as a date prize, are run by the people behind ${BRAND}. Entering is voluntary and separate from your picks. The organizers choose the winner at their discretion, and entering does not guarantee anything. Entrants must be 18 or older. Any meeting should be in a public place, and either person can say no at any time. We may end or change an event at any time.`]] : []),
  ["Respect and safety", `Be kind. Do not harass, pressure, threaten, impersonate, or spam anyone, and do not use ${BRAND} for anything illegal. Anonymous notes are limited and are for a genuine, friendly hello; using them to prank or bully is not allowed. Never share another person's information. We may suspend or remove accounts that break these rules, without notice. You can unmatch, report or block anyone you match with, and you can unblock someone later from your home screen.`],
  ["Meeting in person", `${BRAND} does not screen, vet, or supervise anyone, and we are not responsible for what happens when people meet. Meet in a public place, tell a friend where you are going, and leave if you feel uncomfortable.`],
  ["Contact details", `If you match, you choose whether to share a phone number, Instagram or Snapchat with your match. It is shown only once you both share, and only while the match is open.`],
  ["Your content", `You are responsible for what you provide. You give ${BRAND} permission to use your name and your saved crush only to run the service as described in our Privacy Policy.`],
  ["No warranty", `${BRAND} is provided as is, without warranties of any kind. To the extent allowed by law, ${BRAND} and its creators are not liable for any damages arising from your use of the service or from interactions with other users.`],
  ["Not affiliated with Lehigh University", `${BRAND} is an independent project. It is not run, endorsed or supported by Lehigh University.`],
  ["Changes and ending your account", `We may update these Terms or the service. If you keep using ${BRAND} after a change, you accept the update. You can delete your account at any time using the "Delete my account" button in the app.`],
  ["Contact", `Questions about these Terms? Contact us at campuscrushhhh@gmail.com.`],
];

export default function Terms() {
  return (
    <Shell size="prose">
      <Link href="/" className="mb-4 inline-block text-sm text-stone-500 underline">← Back</Link>
      <div className={card}>
        <Logo className="text-lg" />
        <h1 className="mt-3 text-2xl font-bold">Terms of Service</h1>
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
