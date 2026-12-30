import { api } from "./api";

/** Browser Web Push helpers. Everything degrades gracefully: unsupported browsers and a server without VAPID keys just report their state. */

export type PushConfig = { configured: boolean; publicKey: string | null };
export type PushStatus = { subscribed: boolean; count: number };

export const PUSH_FALLBACK_MESSAGE = "In-app notifications & WhatsApp alerts are active";

export type PushSupport = "supported" | "unsupported" | "ios-install";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined" || typeof navigator === "undefined") return "unsupported";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (hasApis) return "supported";
  const ua = navigator.userAgent || "";
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
  return ios && !standalone ? "ios-install" : "unsupported";
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalised = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalised);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function fetchPushConfig(): Promise<PushConfig> {
  try {
    const c = await api<PushConfig>("/api/v1/push/config");
    return { configured: !!c.configured && !!c.publicKey, publicKey: c.publicKey ?? null };
  } catch {
    return { configured: false, publicKey: null };
  }
}

export async function fetchPushStatus(): Promise<PushStatus> {
  try {
    const s = await api<PushStatus>("/api/v1/push/subscriptions/status");
    return { subscribed: !!s.subscribed, count: Number(s.count) || 0 };
  } catch {
    return { subscribed: false, count: 0 };
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  // Production registers /sw.js (which loads the push handlers). Elsewhere register the push-only worker.
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return navigator.serviceWorker.register("/sw-push.js");
  }
}

export async function currentBrowserSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "supported") return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

export async function enablePush(publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications are blocked for Azantix in this browser's settings." : "Notification permission was not granted.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource }));
  const json = sub.toJSON();
  await api("/api/v1/push/subscriptions", {
    method: "POST",
    body: JSON.stringify({ endpoint: sub.endpoint, keys: json.keys ?? {}, userAgent: navigator.userAgent }),
  });
}

export async function disablePush(): Promise<void> {
  const sub = await currentBrowserSubscription();
  if (sub) {
    await api("/api/v1/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  } else {
    await api("/api/v1/push/subscriptions", { method: "DELETE", body: JSON.stringify({}) }).catch(() => undefined);
  }
}

/** Friendly status line for the settings card. */
export function pushStatusMessage(input: {
  signedIn: boolean;
  support: PushSupport;
  configured: boolean;
  enabled: boolean;
  permission?: string | null;
}): string {
  if (!input.signedIn) return "Sign in to turn on browser push. " + PUSH_FALLBACK_MESSAGE + ".";
  if (input.support === "ios-install") return "On iPhone, add Azantix to your Home Screen to get browser push. " + PUSH_FALLBACK_MESSAGE + ".";
  if (input.support === "unsupported") return "This browser doesn't support push notifications. " + PUSH_FALLBACK_MESSAGE + ".";
  if (!input.configured) return PUSH_FALLBACK_MESSAGE + ". Browser push will be available here once it's switched on.";
  if (input.permission === "denied") return "Notifications are blocked for Azantix in this browser's settings. " + PUSH_FALLBACK_MESSAGE + ".";
  if (input.enabled) return "Browser push is on for this device, alongside in-app notifications and WhatsApp alerts.";
  return "Turn on browser push to get RSVP, table and booking alerts on this device. " + PUSH_FALLBACK_MESSAGE + ".";
}
