const API = process.env.EXPO_PUBLIC_API_URL || "https://azantix-test-api.onrender.com";
// The venue mesh hub (node live/index.mjs on a laptop on venue Wi-Fi) is optional; no default address.
const LIVE = (process.env.EXPO_PUBLIC_LIVE_URL || "").trim();

export async function api(path, { token, method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    const err = new Error("No signal");
    err.offline = true; // the gate falls back to the downloaded ticket list
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function apiBase() {
  return API;
}

export function liveUrl() {
  return LIVE;
}

export function liveWs(eventId) {
  const u = LIVE.replace(/^http/, "ws");
  return new WebSocket(`${u}/live/${eventId}`);
}
