"use client";
import { callApi } from "./firebase";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

// What the notification button should show: unavailable | ios-install | blocked | off | on
export async function pushState() {
  if (!PUBLIC_KEY) return "unavailable";
  if (isIos() && !isInstalled()) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unavailable";
  if (Notification.permission === "denied") return "blocked";
  let sub = null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    sub = await reg?.pushManager.getSubscription();
  } catch {}
  if (!sub) return "off";
  // This device is subscribed. Only call it off if the server clearly says so; if we can't reach the server right now
  // (like while the app is still opening), keep showing it as on instead of flipping the bell off.
  try {
    const s = await callApi("/api/push", { action: "status" });
    if (s.enabled) return "on";
    await callApi("/api/push", { action: "subscribe", subscription: sub.toJSON() }); // the server lost it; save it again
    return "on";
  } catch {
    return "on";
  }
}

export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw Object.assign(new Error("denied"), { code: "denied" });
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
  await callApi("/api/push", { action: "subscribe", subscription: sub.toJSON() });
}

export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch {}
  await callApi("/api/push", { action: "unsubscribe" });
}
