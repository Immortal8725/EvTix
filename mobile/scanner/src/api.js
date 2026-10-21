const API = process.env.EXPO_PUBLIC_API_URL || "https://azantix-test-api.onrender.com";
// The venue mesh hub (node live/index.mjs on a laptop on venue Wi-Fi) is optional; no default address.
const LIVE = (process.env.EXPO_PUBLIC_LIVE_URL || "").trim();

const WAKING = new Set([502, 503, 504]); // Render's free tier answers these while the server wakes up

function offlineError(msg) {
  const err = new Error(msg);
  err.offline = true; // the gate falls back to the downloaded ticket list
  return err;
}

async function once(path, { token, method, body, timeoutMs }) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      signal: ctl.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw offlineError("No signal");
  } finally {
    clearTimeout(timer);
  }
  if (WAKING.has(res.status)) throw offlineError("Server is waking up");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/**
 * Calls the Azantix API. `retries` re-tries network/wake-up failures (not 4xx) so a sleeping
 * test server has time to start (about a minute on Render's free tier).
 */
export async function api(path, { token, method = "GET", body, retries = 0, timeoutMs = 25000, onWait } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await once(path, { token, method, body, timeoutMs });
    } catch (e) {
      if (!e.offline || attempt >= retries) throw e;
      onWait?.(attempt + 1);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

/** Fire-and-forget ping so a sleeping server starts waking while the user types. */
export function wake() {
  fetch(`${API}/health`).catch(() => {});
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
