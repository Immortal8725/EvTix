const API = process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:18080";
const LIVE = process.env.EXPO_PUBLIC_LIVE_URL || "http://127.0.0.1:18083";

export async function api(path, { token, method = "GET", body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function liveWs(eventId) {
  const u = LIVE.replace(/^http/, "ws");
  return new WebSocket(`${u}/live/${eventId}`);
}

export function liveHttp() {
  return LIVE;
}
