"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell, Logo, card, btn, field } from "../lib";
import { clearPending, joinApp, useAuth } from "../firebase";

// First-time students land here right after confirming their email.
export default function Welcome() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [invite, setInvite] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { setInvite(sessionStorage.getItem("cc_invite") || ""); } catch {}
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (user.hasProfile && !busy) router.replace("/pick");
  }, [ready, user, busy, router]);

  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().split(/\s+/).length < 2) return setError("Enter your first and last name.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid phone number.");
    if (!agree) return setError("Please confirm the box to continue.");
    setError("");
    setBusy(true);
    try {
      await joinApp({ name, phone, invite });
      clearPending();
      try { sessionStorage.removeItem("cc_invite"); } catch {}
      router.replace("/pick");
    } catch (err) {
      const c = err?.code;
      setError(
        c === "invite-required" ? "You need an invite code from a friend who's already on here."
        : c === "invite-invalid" ? "That invite code isn't valid or has already been used."
        : c === "bad-name" ? "Enter your real first and last name."
        : c === "bad-phone" ? "Enter a valid phone number."
        : c === "too-many" ? "Too many tries. Please wait a bit and try again."
        : "We couldn't create your account. Please try again."
      );
      setBusy(false);
    }
  };

  if (!ready || !user) return null;

  return (
    <Shell>
      <div className="flex min-h-[80vh] flex-col justify-center">
        <div className="mb-6 text-center text-xl"><Logo /></div>
        <form onSubmit={submit} className={`${card} space-y-3`}>
          <h1 className="text-lg font-bold">Welcome. One last step.</h1>
          <p className="text-sm text-stone-600">Use your real name. It&apos;s how your crush can find you, and it can&apos;t be changed later.</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" autoComplete="name" className={field} />
          <div>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" autoComplete="tel" className={field} />
            <p className="mt-1 text-xs text-stone-500">Only shared with a match, and only if you both choose to swap numbers.</p>
          </div>
          <div>
            <input value={invite} onChange={(e) => setInvite(e.target.value.toUpperCase())} placeholder="Invite code" className={`${field} font-mono tracking-widest`} maxLength={12} autoCapitalize="characters" />
            <p className="mt-1 text-xs text-stone-500">Invite only for now. Ask a friend who&apos;s already on here.</p>
          </div>
          <label className="flex items-start gap-2 text-xs text-stone-600">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-rose-600" />
            <span>
              I am a Lehigh student, I&apos;m 18 or older, and I agree to the{" "}
              <Link href="/terms" className="font-semibold text-rose-600 underline">Terms</Link> and{" "}
              <Link href="/privacy" className="font-semibold text-rose-600 underline">Privacy Policy</Link>.
            </span>
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={`${btn} w-full`}>{busy ? "Joining…" : "Join"}</button>
        </form>
      </div>
    </Shell>
  );
}
