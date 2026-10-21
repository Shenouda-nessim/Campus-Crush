import Link from "next/link";
import { Shell, Logo, card } from "../lib";

export const metadata = { title: "Privacy Policy | LUMATCH" };

const sections = [
  ["What we collect", "Your name, @lehigh.edu email and class year; the pick you make each week; and your match results. We do not collect photos or profile details. We only ask for a phone number if you choose to swap numbers with a match."],
  ["How we use it", "To verify you are a Lehigh student, run the weekly matching, email you sign-in codes and your results, and, only if both people agree, let matched users swap phone numbers."],
  ["Your picks are private", "We never tell anyone who you picked. If a pick is not mutual, the other person is never told. Your picks are not shown to other users or shared with third parties. Picks from earlier weeks are deleted automatically."],
  ["Who can find you", "Other verified Lehigh students can find you only by typing your exact full name. They then see your name, class year and the first part of your Lehigh email (the part before the @). There is no public list of members, and we never tell you who searched for you."],
  ["Saved picks", "If someone you like isn't on LUMATCH yet, you can save a pick using their Lehigh email. We store only a one-way scrambled version of that address, never the address itself, and we never email or message that person. If they join and pick you back, it counts as a match. Saved picks expire after 90 days. Anyone can ask us to remove them from saved picks."],
  ["Phone numbers", "Your phone number is asked for only when you choose to swap numbers with a match. It is shown to that match only after both of you agree, and it is deleted automatically a few days later."],
  ["We do not sell your data", "We do not sell your personal information or use it for advertising. We use service providers (such as hosting, sign-in and email providers) only to operate LUMATCH."],
  ["Storage and security", "We use reasonable measures to protect your information, but no system is perfectly secure. We keep your data while your account is active."],
  ["Your choices", "You can delete your account at any time with the \"Delete my account\" button in the app. That permanently removes your profile, picks, saved pick and sign-in. You can also email us to ask what we hold about you."],
  ["Age", "LUMATCH is only for people 18 or older. If we learn that someone under 18 has signed up, we will delete the account."],
  ["Not affiliated with Lehigh University", "LUMATCH is an independent student project. It is not run, endorsed or supported by Lehigh University."],
  ["Changes and contact", "We may update this policy and will change the date below when we do. Questions or requests? Contact us at [your contact email]."],
];

export default function Privacy() {
  return (
    <Shell size="prose">
      <Link href="/" className="mb-4 inline-block text-sm text-stone-500 underline">← Back</Link>
      <div className={card}>
        <Logo className="text-xl" />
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
