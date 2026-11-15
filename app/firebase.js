"use client";
import { useEffect, useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  getAuth, indexedDBLocalPersistence, initializeAuth, browserLocalPersistence, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signInWithCustomToken, signOut, connectAuthEmulator,
} from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Only for trying the app on your own computer against the local test database (see scripts/dev-preview.mjs).
const EMULATORS = process.env.NEXT_PUBLIC_USE_EMULATORS === "1";

// Initialized lazily so nothing runs during server rendering.
const app = () => getApps()[0] || initializeApp(config);
// Stay signed in as long as the browser allows: IndexedDB first, with localStorage as the backup, and ask the browser
// not to clear this site’s storage.
let authInstance;
export const auth = () => {
  if (!authInstance) {
    try { authInstance = initializeAuth(app(), { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }); }
    catch { authInstance = getAuth(app()); }
    if (EMULATORS) { try { connectAuthEmulator(authInstance, "http://127.0.0.1:9099", { disableWarnings: true }); } catch {} }
    try { navigator.storage?.persist?.(); } catch {}
  }
  return authInstance;
};
let dbInstance;
const db = () => {
  if (!dbInstance) {
    dbInstance = getFirestore(app());
    if (EMULATORS) { try { connectFirestoreEmulator(dbInstance, "127.0.0.1", 8080); } catch {} }
  }
  return dbInstance;
};

export { isCollegeEmail } from "./schools";   // any college (.edu) email; which school is decided in schools.js

// ---------------- Sign-in (one step for new and returning students) ----------------
const PENDING = "cc_pending";
export const savePending = (data) => localStorage.setItem(PENDING, JSON.stringify(data));
export const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING)); } catch { return null; } };
export const clearPending = () => localStorage.removeItem(PENDING);

export const sendLink = (email) =>
  sendSignInLinkToEmail(auth(), email.trim().toLowerCase(), { url: `${window.location.origin}/verify`, handleCodeInApp: true });
export const isLink = () => isSignInWithEmailLink(auth(), window.location.href);
export const completeLink = (email) => signInWithEmailLink(auth(), email.trim().toLowerCase(), window.location.href);
let restoreTried = false;
export async function logOut() {
  restoreTried = true; // signing out on purpose must not sign you straight back in
  await fetch("/api/session", { method: "POST", body: JSON.stringify({ action: "logout" }) }).catch(() => {});
  return signOut(auth());
}
// If this browser forgot the sign-in but still has the long-lasting cookie, sign in again quietly.
async function restoreSession() {
  if (restoreTried) return false;
  restoreTried = true;
  try {
    const r = await fetch("/api/session", { method: "POST", body: JSON.stringify({ action: "restore" }) });
    if (!r.ok) return false;
    const { token } = await r.json();
    await signInWithCustomToken(auth(), token);
    return true;
  } catch { return false; }
}

// 6-digit code sign-in (switched on with NEXT_PUBLIC_EMAIL_CODES=1 once email sending is set up).
export const USE_CODES = process.env.NEXT_PUBLIC_EMAIL_CODES === "1";

export async function callApi(path, body, opts) { return api(path, body, opts); }

async function api(path, body, { signedIn = true } = {}) {
  const headers = { "content-type": "application/json" };
  if (signedIn) headers.authorization = `Bearer ${await auth().currentUser.getIdToken()}`;
  const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "failed"), { code: data.error || "failed" });
  return data;
}

export const requestCode = (email) => api("/api/send-code", { email: email.trim().toLowerCase() }, { signedIn: false });
export async function submitCode(email, code) {
  const { token } = await api("/api/verify-code", { email: email.trim().toLowerCase(), code }, { signedIn: false });
  const cred = await signInWithCustomToken(auth(), token);
  return cred.user;
}

// ---------------- Who you are ----------------
export async function hasProfile(uid) {
  return (await getDoc(doc(db(), "users", uid))).exists();
}

// Current signed-in student: { uid, email, name, phone, hasProfile }, plus `ready` once Firebase has answered.
export function useAuth() {
  const [state, setState] = useState({ user: null, ready: false });
  useEffect(() => {
    return onAuthStateChanged(auth(), async (fu) => {
      if (!fu) {
        if (await restoreSession()) return; // the sign-in listener fires again with the restored user
        return setState({ user: null, ready: true });
      }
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

// ---------------- The app (all of this talks to the server) ----------------
export const joinApp = ({ name, invite }) => api("/api/join", { name, invite, agree: true });   // the signup page only calls this once the 18+ and Terms box is ticked
export const getInvites = () => api("/api/invites", {});
export const eventStatus = () => api("/api/event", { action: "status" });
export const eventEnter = () => api("/api/event", { action: "enter", consent: true });
export const eventWithdraw = () => api("/api/event", { action: "withdraw" });
export const eventAdminList = () => api("/api/event", { action: "admin-list" });
export const eventAdminChoose = (id, chosen = true) => api("/api/event", { action: "admin-choose", id, chosen });
export const listPicks = () => api("/api/crush", { action: "list" });
export const listAlerts = () => api("/api/crush", { action: "alerts" });
export const clearAlerts = () => api("/api/crush", { action: "alerts-clear" });
export const getHints = () => api("/api/crush", { action: "hints" });
export const requestHint = (id, question) => api("/api/crush", { action: "hint-request", id, question });
export const sendHint = (id, data) => api("/api/crush", { action: "hint-send", id, ...data });
export const declineHint = (id) => api("/api/crush", { action: "hint-decline", id });
export const hideHint = (id) => api("/api/crush", { action: "hint-hide", id });
export const blockHinter = (id) => api("/api/crush", { action: "hint-block", id });
export const reportHint = (id) => api("/api/crush", { action: "hint-report", id });
export const blockAsker = (id) => api("/api/crush", { action: "hint-block-asker", id });
export const addPick = (data) => api("/api/crush", { action: "add", ...data });
export const removePick = (id) => api("/api/crush", { action: "remove", id });
export const setPickHint = (id, hint) => api("/api/crush", { action: "hint-set", id, hint });
export const getPrefs = () => api("/api/crush", { action: "prefs" });
export const setPrefs = (hideLooks) => api("/api/crush", { action: "prefs-set", hideLooks });
export const labelPick = (id, name) => api("/api/crush", { action: "label", id, name });
export const resumePick = (id) => api("/api/crush", { action: "resume", id });
export const getMatch = () => api("/api/match", {});
export const shareContact = (contact) => api("/api/match", { action: "swap", contact });
export const unmatchMatch = () => api("/api/match", { action: "unmatch" });
export const blockMatch = () => api("/api/match", { action: "block" });
export const listBlocks = () => api("/api/match", { action: "blocks" });
export const unblockUser = (id) => api("/api/match", { action: "unblock", id });
export const reportMatch = (reason) => api("/api/match", { action: "report", reason });
export const deleteMyAccount = () => api("/api/delete-account", {});
export const unsubscribe = (e, s) => api("/api/unsubscribe", { e, s }, { signedIn: false });
