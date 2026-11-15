import Link from "next/link";
import { Shell, Logo, card } from "../lib";
import { BRAND, OLD_BRAND } from "../brand";
import { EVENT } from "../event/config";

export const metadata = { title: `Terms of Service | ${BRAND}` };

const sections = [
  ["Who can use " + BRAND, `${BRAND} is for current students at a US college or university who are 18 or older and have a verified college email (one ending in .edu). Each school is its own private group, and you can only pick, match with and hear about people at your own school. When you join you confirm that you are, and we keep a record of that. You may only create one account, and you must give your real name and accurate information. Pretending to be another person is not allowed. If you are not eligible, do not use ${BRAND}.`],
  ["Accepting these Terms", `By creating an account or using ${BRAND} you agree to these Terms and to our Privacy Policy. If you don't agree, don't use it.`],
  ["How it works", `You can pick up to 5 people at a time, and add up to 7 new picks per week. Your picks stay saved until you remove them. If two people have picked each other, they get a match right away. You can only have one match at a time, and while you're matched your other picks are put on hold until it ends. A match lasts 48 hours and is then removed. Matches are not guaranteed, and we make no promise that you will match with anyone.`],
  ...(EVENT.on ? [["Events", `Optional events, such as a date prize, are run by the people behind ${BRAND}. Entering is voluntary and separate from your picks. The organizers choose the winner at their discretion, and entering does not guarantee anything. Entrants must be 18 or older. Any meeting should be in a public place, and either person can say no at any time. We may end or change an event at any time.`]] : []),
  ["Respect and safety", `Be kind. Do not harass, pressure, threaten, impersonate, or spam anyone, and do not use ${BRAND} for anything illegal. Do not use hints or notes to reveal, guess at or share someone's private information, and do not try to find out who picked you by guessing, scraping, automated tools or any other way around how the app works. Anonymous notes use set phrases only, are limited, and are for a genuine, friendly hello; using them to prank, pressure or bully is not allowed. Do not share another person's information or screenshots of what they sent you. You can unmatch, report or block anyone, and you can unblock someone later from your home screen.`],
  ["Reports and enforcement", `If someone breaks these rules, report them in the app or email us. We may remove hints, notes or matches, and suspend or delete accounts that break these rules or put people at risk, without notice. We may share information with the authorities if the law requires it or to prevent serious harm, as described in the Privacy Policy. We have no duty to monitor users, and we are not required to act on every report.`],
  ["Meeting in person", `${BRAND} does not screen, vet, run background checks on, or supervise anyone, and we cannot confirm that people are who they say they are beyond checking their school email. We are not responsible for what happens when people meet. Meet in a public place, tell a friend where you are going, and leave if you feel uncomfortable. In an emergency, call 911.`],
  ["Contact details", `If you match, you choose whether to share a phone number, Instagram or Snapchat with your match. It is shown only once you both share, and only while the match is open. Once shared, we can't take it back from the other person, so only share what you're comfortable with.`],
  ["Your content", `You are responsible for what you provide, including names, hints, questions and replies. You confirm that you are allowed to share it. You give ${BRAND} permission to use it only to run the service as described in our Privacy Policy.`],
  ["Other people's actions", `Other users are responsible for what they say and do. We are not responsible for what any user does or says, on ${BRAND} or off it.`],
  ["No warranty", `${BRAND} is provided as is and as available, without warranties of any kind. We don't promise it will always work, be secure, or be free of errors, or that it will lead to a match or a relationship.`],
  ["Limit of responsibility", `To the extent allowed by law, ${BRAND} and its creators are not liable for indirect or consequential damages, or for any damages arising from your use of the service or from interactions with other users. If you are responsible for harm caused by breaking these Terms, you agree to cover any loss that causes us, to the extent allowed by law.`],
  ["Not affiliated with any school", `${BRAND} (formerly ${OLD_BRAND}) is an independent project. It is not run, endorsed or supported by any college or university.`],
  ["Changes and ending your account", `We may update these Terms or the service, and may stop the service at any time. If a change matters, we will tell members in the app, and if you keep using ${BRAND} after a change, you accept the update. You can delete your account at any time using the "Delete my account" button in the app.`],
  ["Contact", `Questions about these Terms, or want to report a problem? Contact us at campuscrushhhh@gmail.com.`],
];

export default function Terms() {
  return (
    <Shell size="prose">
      <Link href="/" className="mb-4 inline-block text-sm text-stone-500 underline">← Back</Link>
      <div className={card}>
        <Logo className="text-lg" />
        <h1 className="mt-3 text-2xl font-bold">Terms of Service</h1>
        <p className="mb-4 text-xs text-stone-500">Last updated: November 2026</p>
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
