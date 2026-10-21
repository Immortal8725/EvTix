// Browse + event page load test. Run: k6 run -e API=https://api.example.co.za loadtest/browse.k6.js
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "1m", target: 200 },
    { duration: "3m", target: 1000 },
    { duration: "1m", target: 0 },
  ],
  thresholds: { http_req_failed: ["rate<0.01"], http_req_duration: ["p(95)<800"] },
};

const API = __ENV.API || "http://localhost:8080";

export default function () {
  const list = http.get(`${API}/api/v1/events`);
  check(list, { "events 200": (r) => r.status === 200 });
  const body = list.json();
  const events = Array.isArray(body) ? body : body.events || [];
  if (events.length) {
    const e = events[Math.floor(Math.random() * events.length)];
    check(http.get(`${API}/api/v1/events/${e.id}`), { "event 200": (r) => r.status === 200 });
    http.get(`${API}/api/v1/events/${e.id}/queue`);
  }
  check(http.get(`${API}/actuator/health`), { "health up": (r) => r.status === 200 });
  sleep(1);
}
