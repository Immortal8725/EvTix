import { tokenFor } from "./session";

export type User = {
  id: string;
  phone: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  role: string;
  /** Roles granted to this number by a super admin. Explorer is always included. */
  roles?: string[];
  registered?: boolean;
  hasPasscode?: boolean;
  name: string;
  province?: string;
  referralCode?: string;
  referralCredit?: number;
};

export type AuthResult = { accessToken: string; refreshToken?: string; needsRegistration?: boolean; user: User };

export const ROLE_LABELS: Record<string, string> = {
  buyer: "Explorer",
  organizer: "Organiser",
  crew: "Crew",
  vendor: "Vendor",
  staff: "Gate staff",
  scanner: "Scanner",
  supervisor: "Door supervisor",
  affiliate: "Affiliate",
  ambassador: "Campus ambassador",
  admin: "Admin",
  super_admin: "Super admin",
};

export const roleLabel = (r: string) => ROLE_LABELS[r] ?? r;

/** Where each role lands on the website after picking it. */
export function homeForRole(role: string) {
  if (role === "scanner" || role === "staff" || role === "supervisor") return "/scanner";
  if (role === "admin" || role === "super_admin") return "/admin";
  if (role === "organizer") return "/organizer";
  if (role === "crew") return "/jobs/profile";
  if (role === "vendor") return "/vendor";
  if (role === "affiliate") return "/affiliate";
  if (role === "ambassador") return "/ambassador";
  return "/";
}

const REF = "vula.ref";
const SRC = "vula.src";
const PENDING_INTEREST = "evtix.pendingInterest";

export function safeNext(next?: string | null) {
  if (!next) return "/";
  const path = next.trim();
  if (!path || path.length > 512) return "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return "/";
  const lower = path.toLowerCase();
  if (lower.includes("\\") || lower.includes("://") || lower.includes("javascript:") || lower.includes("data:")
    || lower.includes("%2f%2f") || lower.includes("%5c") || lower.includes("@")) {
    return "/";
  }
  return path;
}

export function captureSource(code?: string | null) {
  if (typeof window === "undefined") return;
  if (code && code.trim()) localStorage.setItem(SRC, code.trim());
}

export function getSource() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(SRC);
}

export function rememberInterest(eventId: string) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(PENDING_INTEREST, eventId);
}

export function takeInterest(eventId: string) {
  if (typeof window === "undefined") return false;
  if (sessionStorage.getItem(PENDING_INTEREST) !== eventId) return false;
  sessionStorage.removeItem(PENDING_INTEREST);
  return true;
}

export function captureReferral(code?: string | null) {
  if (typeof window === "undefined") return;
  if (!code || !code.trim()) return;
  const clean = code.trim().toUpperCase();
  localStorage.setItem(REF, clean);
  // Count one visit per code per browser per day for the affiliate dashboard. Best effort; never blocks the page.
  const key = `azantix.refclick.${clean}`;
  const today = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(key) === today) return;
  localStorage.setItem(key, today);
  fetch("/api/v1/affiliates/click", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: clean }),
    keepalive: true,
  }).catch(() => {});
}

export function getReferral() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REF);
}

const TOKEN = "vula.token";
export const DEVICE = "vula.device";

/** Server errors become something a buyer can act on. Read-only mode carries its own friendly message. */
export function friendlyError(status: number, data: { error?: string; readOnly?: boolean }): string {
  if (data.readOnly && data.error) return data.error;
  if (status === 429) return data.error || "Too many tries. Wait a minute; your place is kept.";
  if (status >= 500) return "Azantix is very busy right now. Please try again in a moment.";
  return data.error || `Request failed (${status})`;
}

/** One signed token per browser, needed to join big on-sale waiting rooms and check out. */
export async function ensureDeviceToken(): Promise<void> {
  if (typeof window === "undefined" || localStorage.getItem(DEVICE)) return;
  const r = await api<{ deviceToken: string }>("/api/v1/device-token", { method: "POST" });
  localStorage.setItem(DEVICE, r.deviceToken);
}
const USER = "vula.user";

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN);
}

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER);
  return raw ? (JSON.parse(raw) as User) : null;
}

/** Fired on window whenever the signed-in session changes, so the header and open pages update. */
export const SESSION_EVENT = "vula:session";

function announce() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EVENT));
}

export function setSession(token: string, user: User) {
  localStorage.setItem(TOKEN, token);
  localStorage.setItem(USER, JSON.stringify(user));
  announce();
}

/** Updates the stored user (e.g. after /users/me) without touching the token. */
export function saveUser(user: User) {
  localStorage.setItem(USER, JSON.stringify(user));
  announce();
}

export function clearSession() {
  localStorage.removeItem(TOKEN);
  localStorage.removeItem(USER);
  localStorage.removeItem(STAFF_TOKEN);
  announce();
}

const STAFF_TOKEN = "vula.staff.token";

/** Door-staff (event PIN) token. Kept apart from the person's own session; only sent to gate endpoints. */
export function setStaffToken(token: string | null) {
  if (token) localStorage.setItem(STAFF_TOKEN, token);
  else localStorage.removeItem(STAFF_TOKEN);
}

export function getStaffToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(STAFF_TOKEN);
}

/** An error answered by the API, carrying the HTTP status so callers can tell a rejected session (401) from other failures. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** True when the API refused the stored session (401, or the API's "Sign in to continue" reply). Network failures and server errors are never this. */
export function isSessionRejected(e: unknown): boolean {
  if (e instanceof ApiError) return e.status === 401;
  return e instanceof Error && e.message === "Sign in to continue";
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const token = tokenFor(path, getToken(), getStaffToken());
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const device = typeof window === "undefined" ? null : localStorage.getItem(DEVICE);
  if (device) headers.set("X-Device-Token", device);
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, friendlyError(res.status, data as { error?: string; readOnly?: boolean }));
  }
  return data as T;
}

/** Multipart upload (photos). The browser sets the multipart boundary, so no Content-Type here. */
export async function upload<T>(path: string, file: File, fields: Record<string, string> = {}, method = "POST"): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(path, { method, body: form, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Upload failed (${res.status})`);
  }
  return data as T;
}

/** Multipart upload with progress (0-1), for posters on slow mobile data. */
export function uploadWithProgress<T>(path: string, file: Blob, filename: string, onProgress: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file, filename);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data: unknown = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else if (xhr.status === 413) {
        reject(new Error(filename && /\.(mp4|mov|m4v|webm|3gp)$/i.test(filename)
          ? "That video is too big to upload. Max 50 MB / 90 seconds."
          : "That image is too big to upload. Posters must be 5 MB or smaller."));
      }
      else reject(new Error((data as { error?: string }).error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(form);
  });
}

export function zar(n: number | string | undefined) {
  return money(n, "ZAR");
}

export function money(n: number | string | undefined, currency = "ZAR") {
  const v = typeof n === "string" ? Number(n) : n || 0;
  const locale = currency === "NGN" ? "en-NG" : currency === "KES" ? "en-KE" : "en-ZA";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
}

export function when(iso?: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    // Fixed to South African time so the server (UTC on Vercel) and the visitor's browser render the same text.
    timeZone: "Africa/Johannesburg",
  }).format(new Date(iso));
}
