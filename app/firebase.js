"use client";
import { useEffect, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  getAuth, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut,
} from "firebase/auth";
import { doc, getDoc, getFirestore, increment, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialized lazily so nothing runs during server rendering.
const app = () => getApps()[0] || initializeApp(config);
export const auth = () => getAuth(app());
const db = () => getFirestore(app());

// When picking opens. Override with NEXT_PUBLIC_LAUNCH_DATE (ISO string).
export const LAUNCH = new Date(process.env.NEXT_PUBLIC_LAUNCH_DATE || "2026-11-06T18:00:00-05:00");

export const isLehighEmail = (e) => /^[^\s@]+@lehigh\.edu$/i.test(e.trim());
const PENDING = "lum_pending";

export const savePending = (data) => localStorage.setItem(PENDING, JSON.stringify(data));
export const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING)); } catch { return null; } };
export const clearPending = () => localStorage.removeItem(PENDING);

export const sendLink = (email) =>
  sendSignInLinkToEmail(auth(), email.trim().toLowerCase(), {
    url: `${window.location.origin}/verify`,
    handleCodeInApp: true,
  });

export const isLink = () => isSignInWithEmailLink(auth(), window.location.href);
export const completeLink = (email) => signInWithEmailLink(auth(), email.trim().toLowerCase(), window.location.href);
export const logOut = () => signOut(auth());

export async function hasProfile(uid) {
  return (await getDoc(doc(db(), "users", uid))).exists();
}

// Creates the profile and bumps the public sign-up counter in one atomic write.
export async function createProfile(fu, { name, phone }) {
  const statsRef = doc(db(), "meta", "stats");
  const stats = await getDoc(statsRef);
  const batch = writeBatch(db());
  batch.set(doc(db(), "users", fu.uid), {
    name: name.trim(), phone: phone.trim(), email: fu.email, createdAt: serverTimestamp(),
  });
  if (stats.exists()) batch.update(statsRef, { signups: increment(1) });
  else batch.set(statsRef, { signups: 1 });
  await batch.commit();
}

export function useSignupCount() {
  const [n, setN] = useState(null);
  useEffect(() => {
    return onSnapshot(doc(db(), "meta", "stats"), (s) => setN(s.exists() ? s.data().signups : 0), () => setN(null));
  }, []);
  return n;
}

// Current signed-in student: { uid, email, name, phone }, plus `ready` once Firebase has answered.
export function useAuth() {
  const [state, setState] = useState({ user: null, ready: false });
  useEffect(() => {
    return onAuthStateChanged(auth(), async (fu) => {
      if (!fu) return setState({ user: null, ready: true });
      let p = null;
      try {
        const s = await getDoc(doc(db(), "users", fu.uid));
        if (s.exists()) p = s.data();
      } catch {}
      setState({ user: { uid: fu.uid, email: fu.email, name: p?.name || "", phone: p?.phone || "", hasProfile: !!p }, ready: true });
    });
  }, []);
  return state;
}
