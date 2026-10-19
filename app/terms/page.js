import Link from "next/link";
import { Shell, Logo, card } from "../lib";

export const metadata = { title: "Terms of Service | LUMATCH" };

const sections = [
  ["Who can use LUMATCH", "LUMATCH is for current Lehigh University students who are 18 or older and have a verified @lehigh.edu email. You may only create one account, and you must give accurate information."],
  ["How LUMATCH works", "Each week you may pick one person. Your pick is private. The person you pick is only told if they also picked you. A mutual pick creates a match. Matches are not guaranteed, and we make no promise that you will match with anyone."],
  ["Respect and safety", "Be kind. Do not harass, pressure, threaten, impersonate, or spam anyone, and do not use LUMATCH for anything illegal. Never share another person's information. We may suspend or remove accounts that break these rules, without notice."],
  ["Meeting in person", "LUMATCH does not screen, vet, or supervise anyone, and we are not responsible for what happens when people meet. Meet in a public place, tell a friend where you are going, and leave if you feel uncomfortable."],
  ["Phone numbers and texts", "You may be texted about your weekly results. Message and data rates may apply, and you can opt out at any time. Your number is shared with a match only if you both choose to swap numbers."],
  ["Your content", "You are responsible for what you provide. You give LUMATCH permission to use your name and picks only to run the service as described in our Privacy Policy."],
  ["No warranty", "LUMATCH is provided as is, without warranties of any kind. To the extent allowed by law, LUMATCH and its creators are not liable for any damages arising from your use of the service or from interactions with other users."],
  ["Changes and ending your account", "We may update these Terms or the service. If you keep using LUMATCH after a change, you accept the update. You can delete your account at any time by contacting us."],
  ["Contact", "Questions about these Terms? Contact us at [your contact email]."],
];

export default function Terms() {
  return (
    <Shell size="prose">
      <Link href="/" className="mb-4 inline-block text-sm text-stone-500 underline">← Back</Link>
      <div className={card}>
        <Logo className="text-xl" />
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
