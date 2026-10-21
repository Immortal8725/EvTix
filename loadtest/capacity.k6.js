// Finds the breaking point of one flow. Stops by itself when p95 goes over 2 s or more than 5% of requests fail.
//   k6 run -e API=http://localhost:8080 -e MODE=browse   loadtest/capacity.k6.js
//   k6 run -e API=... -e MODE=checkout -e EVENT=<id> -e TYPE=<ticketTypeId> -e TOKENS=t1,t2 loadtest/capacity.k6.js
//   k6 run -e API=... -e MODE=scan -e STAFF=<staff token> -e QR=<ticket qr> loadtest/capacity.k6.js
// Optional: -e P95=<abort ms, default 2000>  -e PEAK=<max VUs or req/s>  -e MINUTES=<ramp length>
import http from "k6/http";
import { check } from "k6";

const API = __ENV.API || "http://localhost:8080";
const MODE = __ENV.MODE || "browse";
const PEAK = Number(__ENV.PEAK || (MODE === "browse" ? 1000 : 300));
const MIN = Number(__ENV.MINUTES || 3);
const tokens = (__ENV.TOKENS || "").split(",").filter(Boolean);

const stop = { threshold: `p(95)<${__ENV.P95 || 2000}`, abortOnFail: true, delayAbortEval: "15s" };
export const options = {
  // Some sandboxes need a fixed address: -e HOSTS=host=ip
  hosts: __ENV.HOSTS ? Object.fromEntries([__ENV.HOSTS.split("=")]) : undefined,
  scenarios:
    MODE === "browse"
      ? { browse: { executor: "ramping-vus", startVUs: 1, stages: [{ duration: `${MIN}m`, target: PEAK }], gracefulRampDown: "5s" } }
      : {
          [MODE]: {
            executor: "ramping-arrival-rate", startRate: 1, timeUnit: "1s", preAllocatedVUs: 50, maxVUs: 2000,
            stages: [{ duration: `${MIN}m`, target: PEAK }],
          },
        },
  thresholds: { http_req_duration: [stop], http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "15s" }] },
  summaryTrendStats: ["avg", "p(50)", "p(95)", "p(99)", "max"],
};

// 409 (sold out / held) and 200 duplicate scans are correct answers under load, not failures.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }, 409));

export default function () {
  if (MODE === "browse") {
    const r = http.get(`${API}/api/v1/events`, { tags: { name: "events" } });
    check(r, { ok: (x) => x.status === 200 });
    const list = r.status === 200 ? (Array.isArray(r.json()) ? r.json() : r.json().events || []) : [];
    if (list.length) http.get(`${API}/api/v1/events/${list[Math.floor(Math.random() * list.length)].id}`, { tags: { name: "event" } });
  } else if (MODE === "checkout") {
    const t = tokens[Math.floor(Math.random() * tokens.length)];
    http.post(`${API}/api/v1/orders`, JSON.stringify({ eventId: __ENV.EVENT, items: [{ ticketTypeId: __ENV.TYPE, quantity: 1 }] }),
      { headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, tags: { name: "order" } });
  } else {
    http.post(`${API}/api/v1/scan/validate`, JSON.stringify({ qrData: __ENV.QR, gate: "Load", scanMethod: "qr" }),
      { headers: { "content-type": "application/json", authorization: `Bearer ${__ENV.STAFF}` }, tags: { name: "scan" } });
  }
}
