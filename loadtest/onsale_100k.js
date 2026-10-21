// Waiting-room load: 100 000 people already in the room (seeded in the database by loadtest/onsale_100k_seed.sql);
// virtual users hammer the status and event endpoints while the release lets people in.
// Run: k6 run -e BASE=http://localhost:18090/api/v1 -e EVENT=<id> -e TOKENS=t1,t2,t3 loadtest/onsale_100k.js
import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';
const BASE = __ENV.BASE, EVENT = __ENV.EVENT, TOKENS = (__ENV.TOKENS || '').split(',').filter(Boolean);
const statusMs = new Trend('queue_status_ms', true);
export const options = {
  scenarios: { poll: { executor: 'constant-arrival-rate', rate: Number(__ENV.RATE || 500), timeUnit: '1s', duration: __ENV.DUR || '90s', preAllocatedVUs: 200, maxVUs: 800 } },
  thresholds: { http_req_failed: ['rate<0.01'], queue_status_ms: ['p(95)<500'] },
};
export function setup() {
  for (const t of TOKENS) {
    const dev = http.post(`${BASE}/device-token`, null, { headers: { Authorization: `Bearer ${t}` } }).json('token');
    http.post(`${BASE}/events/${EVENT}/queue/join`, null, { headers: { Authorization: `Bearer ${t}`, 'X-Device-Token': dev } });
  }
}
export default function () {
  const r = Math.random();
  if (r < 0.6 && TOKENS.length) {
    const t = TOKENS[Math.floor(Math.random() * TOKENS.length)];
    const res = http.get(`${BASE}/events/${EVENT}/queue`, { headers: { Authorization: `Bearer ${t}` } });
    statusMs.add(res.timings.duration);
    check(res, { 'queue ok': (x) => x.status === 200 });
  } else if (r < 0.8) {
    const res = http.get(`${BASE}/events/${EVENT}/onsale`);
    statusMs.add(res.timings.duration);
    check(res, { 'onsale ok': (x) => x.status === 200 });
  } else {
    check(http.get(`${BASE}/events`), { 'browse ok': (x) => x.status === 200 });
  }
}
