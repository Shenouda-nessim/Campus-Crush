import Link from "next/link";
import { Shell, Logo, card } from "../lib";

export const metadata = { title: "Privacy Policy | LUMATCH" };

const sections = [
  ["What we collect", "Your name, @lehigh.edu email, phone number, the pick you make each week, and your match results. We do not collect photos or profile details."],
  ["How we use it", "To verify you are a Lehigh student, run the weekly matching, tell you your results by email or text, and, only if both people agree, let matched users swap phone numbers."],
  ["Your picks are private", "We never tell anyone who you picked. If a pick is not mutual, the other person is never told. Your picks are not shown to other users or shared with third parties."],
  ["Who sees your information", "Other verified Lehigh students can see your name in the pick list. Your email and phone number are never shown to other users, except that your phone number is shared with a match after you both choose to swap."],
  ["We do not sell your data", "We do not sell your personal information or use it for advertising. We use service providers (such as hosting, sign-in, and text message providers) only to operate LUMATCH."],
  ["Texts", "By signing up you agree to receive texts about your results. Message and data rates may apply. You can opt out at any time and still use LUMATCH."],
  ["Storage and security", "We use reasonable measures to protect your information, but no system is perfectly secure. We keep your data while your account is active."],
  ["Your choices", "You can ask us to access, correct, or delete your account and data at any time. Deleting your account removes your name, email, phone number, and picks."],
  ["Age", "LUMATCH is only for people 18 or older. If we learn that someone under 18 has signed up, we will delete the account."],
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
