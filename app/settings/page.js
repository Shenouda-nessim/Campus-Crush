"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Shell, Header, card } from "../lib";
import { DeleteAccount } from "../DeleteAccount";
import { useAuth } from "../firebase";

// Account settings. Deleting an account lives here, not on the main screens, so it can't be tapped by accident.
export default function Settings() {
  const router = useRouter();
  const { user, ready } = useAuth();

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/");
    else if (!user.hasProfile) router.replace("/welcome");
  }, [ready, user, router]);

  if (!ready || !user?.hasProfile) return null;

  return (
    <Shell size="prose">
      <Header />
      <div className={card}>
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="mt-3 text-sm text-stone-600">Signed in as <b className="text-rose-950">{user.email}</b></p>
        <button onClick={() => router.push("/pick")} className="mt-4 text-sm font-semibold text-rose-700 underline">Back to your picks</button>
      </div>
      <DeleteAccount />
    </Shell>
  );
}
