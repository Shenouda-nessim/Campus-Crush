"use client";
import { useEffect, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  getAuth, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signInWithCustomToken, signOut,
} from "firebase/auth";
import { doc, getDoc, getFirestore, increment, onSnapshot, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";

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

// When picking opens if no week has been set up yet. Override with NEXT_PUBLIC_LAUNCH_DATE (ISO string).
export const LAUNCH = new Date(process.env.NEXT_PUBLIC_LAUNCH_DATE || "2026-11-06T18:00:00-05:00");

export const CLASS_YEARS = ["Freshman", "Sophomore", "Junior", "Senior", "Graduate"];
export const isLehighEmail = (e) => /^[^\s@]+@lehigh\.edu$/i.test(e.trim());

// ---------------- Email sign-in (one step for new and returning students) ----------------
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

// 6-digit code sign-in (switched on with NEXT_PUBLIC_EMAIL_CODES=1 once email sending is set up).
export const USE_CODES = process.env.NEXT_PUBLIC_EMAIL_CODES === "1";

async function api(path, body, { signedIn = false } = {}) {
  const headers = { "content-type": "application/json" };
  if (signedIn) headers.authorization = `Bearer ${await auth().currentUser.getIdToken()}`;
  const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "failed"), { code: data.error || "failed" });
  return data;
}

export const requestCode = (email) => api("/api/send-code", { email: email.trim().toLowerCase() });
export async function submitCode(email, code) {
  const { token } = await api("/api/verify-code", { email: email.trim().toLowerCase(), code });
  const cred = await signInWithCustomToken(auth(), token);
  return cred.user;
}

// ---------------- Profiles ----------------
export async function hasProfile(uid) {
  return (await getDoc(doc(db(), "users", uid))).exists();
}

// Creates the profile and bumps the public sign-up counter in one atomic write. No phone number is
// collected here; it is only asked for if you choose to swap numbers with a match.
export async function createProfile(fu, { name, classYear }) {
  const statsRef = doc(db(), "meta", "stats");
  const stats = await getDoc(statsRef);
  const batch = writeBatch(db());
  batch.set(doc(db(), "users", fu.uid), { name: name.trim(), email: fu.email, classYear, createdAt: serverTimestamp() });
  // The directory holds a name and class year. It can't be listed, only looked up by exact-name search.
  batch.set(doc(db(), "directory", fu.uid), { name: name.trim(), classYear });
  if (stats.exists()) batch.update(statsRef, { signups: increment(1) });
  else batch.set(statsRef, { signups: 1 });
  await batch.commit();
  await claimProfile().catch(() => {});
}

export function useSignupCount() {
  const [n, setN] = useState(null);
  useEffect(() => {
    return onSnapshot(doc(db(), "meta", "stats"), (s) => setN(s.exists() ? s.data().signups : 0), () => setN(null));
  }, []);
  return n;
}

// Current signed-in student: { uid, email, name, classYear, hasProfile }, plus `ready` once Firebase has answered.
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
      setState({ user: { uid: fu.uid, email: fu.email, name: p?.name || "", classYear: p?.classYear || "", hasProfile: !!p }, ready: true });
    });
  }, []);
  return state;
}

// ---------------- Weekly picking ----------------

// Current week, set by the admin at meta/week: { id, opensAt, locksAt (optional), revealAt } (ms since epoch).
export function useWeek() {
  const [state, setState] = useState({ week: null, ready: false });
  useEffect(() => {
    return onSnapshot(
      doc(db(), "meta", "week"),
      (s) => {
        const w = s.exists() ? s.data() : null;
        setState({ week: w ? { ...w, locksAt: w.locksAt ?? w.revealAt } : null, ready: true });
      },
      () => setState({ week: null, ready: true })
    );
  }, []);
  return state;
}

export async function getName(uid) {
  const s = await getDoc(doc(db(), "directory", uid));
  return s.exists() ? s.data() : null;
}

export async function getMyPick(week, uid) {
  const s = await getDoc(doc(db(), "picks", `${week.id}_${uid}`));
  return s.exists() ? s.data() : null;
}

// Creates this week's pick, or changes it (allowed until the lock). Also remembers it for next week.
export async function lockPick(week, uid, to) {
  await setDoc(doc(db(), "picks", `${week.id}_${uid}`), { week: week.id, from: uid, to });
  await setDoc(doc(db(), "standing", uid), { to }).catch(() => {});
}

export async function getStanding(uid) {
  try {
    const s = await getDoc(doc(db(), "standing", uid));
    return s.exists() ? s.data().to : null;
  } catch {
    return null;
  }
}

// You can only read their pick if it is mutual (enforced by the security rules).
export async function isMutual(week, uid, to) {
  try {
    const s = await getDoc(doc(db(), "picks", `${week.id}_${to}`));
    return s.exists() && s.data().to === uid;
  } catch {
    return false;
  }
}

export const sendSwap = (week, uid, withUid, phone) =>
  setDoc(doc(db(), "swaps", `${week.id}_${uid}`), { week: week.id, from: uid, with: withUid, phone, createdAt: serverTimestamp() });

export async function readSwap(week, uid) {
  try {
    const s = await getDoc(doc(db(), "swaps", `${week.id}_${uid}`));
    return s.exists() ? s.data() : null;
  } catch {
    return null;
  }
}

// ---------------- Search, saved picks, safety (these call the server) ----------------
export const searchName = (name) => api("/api/search", { name }, { signedIn: true });
export const saveWaitingPick = (email) => api("/api/waiting", { email }, { signedIn: true });
export const refreshWaiting = () => api("/api/waiting", { action: "activate" }, { signedIn: true });
export const claimProfile = () => api("/api/claim", {}, { signedIn: true });
export const deleteMyAccount = () => api("/api/delete-account", {}, { signedIn: true });

export const blockUser = (uid, target) =>
  setDoc(doc(db(), "blocks", `${uid}_${target}`), { blocker: uid, blocked: target, createdAt: serverTimestamp() });
export const reportUser = (uid, target, reason) =>
  setDoc(doc(db(), "reports", `${uid}_${target}_${Date.now()}`), { reporter: uid, target, reason: reason.slice(0, 500), createdAt: serverTimestamp() });
