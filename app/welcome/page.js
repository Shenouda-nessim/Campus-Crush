"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn } from "../lib";
import { CLASS_YEARS, auth, clearPending, createProfile, useAuth } from "../firebase";

const field = "w-full rounded-xl border border-rose-200 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400";

// First-time students land here right after confirming their email: just a name and class year.
export default function Welcome() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [name, setName] = useState("");
  const [classYear, setClassYear] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (user.hasProfile && !busy) router.replace("/pick");
  }, [ready, user, busy, router]);

  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().split(/\s+/).length < 2) return setError("Enter your first and last name.");
    if (!classYear) return setError("Choose your class year.");
    if (!agree) return setError("Please confirm the box to continue.");
    setError("");
    setBusy(true);
    try {
      await createProfile(auth().currentUser, { name, classYear });
      clearPending();
      router.replace("/pick");
    } catch {
      setError("We couldn't save your details. Please try again.");
      setBusy(false);
    }
  };

  if (!ready || !user) return null;

  return (
    <Shell>
      <div className="flex min-h-[80vh] flex-col justify-center">
        <div className="mb-6 text-center text-3xl"><Logo /></div>
        <form onSubmit={submit} className={`${card} space-y-3`}>
          <h1 className="text-lg font-bold">Welcome. One last step.</h1>
          <p className="text-sm text-stone-600">Use your real name. It&apos;s how your crush finds you, and it can&apos;t be changed later.</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" autoComplete="name" className={field} />
          <select value={classYear} onChange={(e) => setClassYear(e.target.value)} className={field}>
            <option value="">Class year</option>
            {CLASS_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <label className="flex items-start gap-2 text-xs text-stone-600">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-rose-600" />
            <span>
              I am a Lehigh student, I&apos;m 18 or older, and I agree to the{" "}
              <Link href="/terms" className="font-semibold text-rose-600 underline">Terms</Link> and{" "}
              <Link href="/privacy" className="font-semibold text-rose-600 underline">Privacy Policy</Link>.
            </span>
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Saving…" : "Join LUMATCH"}</button>
          <p className="text-center text-xs text-stone-400">No photos. No phone number needed. Your picks stay private.</p>
        </form>
      </div>
    </Shell>
  );
}
