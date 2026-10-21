# Azantix capacity: measured on 21 Oct 2026, with estimates

Tool: `loadtest/capacity.k6.js` (k6 1.3). Each run ramps up load and stops by itself once p95 goes over 2 s or more than 5% of requests fail.
In checkout, 409 (sold out or held) counts as a correct answer. In scans, "already scanned" counts as a correct answer.

## Measured

| Setup | Browse events (GET /events + one event) | Checkout (POST /orders, one hot ticket type) | Door scans (POST /scan/validate) | Where it broke |
|---|---|---|---|---|
| **Local, PR5–PR6 code.** Shared 8-vCPU box (k6 and other jobs ran on the same box), local Postgres, Hikari pool 12 | **≈2 700 req/s.** At 1 500 users with no think time: p95 0.56 s. At 5 000: p95 1.87 s, 0 errors | **≈210 orders/s sustained** (30 620 real holds in 2.5 min). p95 went over 2 s as the ramp passed ≈250–450/s | **≈700 scans/s sustained** (128 k scans). p95 1.75 s at the top of a ramp to 1 500/s, 0 errors | CPU: the API used about 2.5–3 cores and k6 used the rest. DB connections stayed at the pool cap of 12–14. Heap ≈1.2 GB. Checkout queues on the row lock of a single hot ticket type, which is the safe outcome: no oversell |
| **Render test API, current main.** Free tier (0.1 CPU, 512 MB) + Supabase free | **≈6.5 req/s.** One user already sees 1.6–2 s per `/events` call; at 60 users p95 was 12.3 s, but there were 0 errors | Not run (see below) | Not run (see below) | CPU (0.1 vCPU) and the database round trip from Render to Supabase. Health checks answer in 0.3 s, while `/events` takes about 1.7 s even with one user |

Checkout and scans weren't run against the test API on purpose. Both need signed-in buyers and staff, and on that server sign-in sends real SMS codes (money). Its events also include real organiser events ("one", "grace power house", "zandy"). The remote run was read-only and lasted 2 minutes, so there was no test data to clean up.

Locally, 40 buyers raced for the last 5 tickets: 5 were sold, 35 were refused, and stock ended at 0 (`oversell.py`).

## Estimates for paid tiers (Estimate)

How these were worked out: the API is CPU-bound. The local run had about 2.5–3 cores available for the API. Scale that by vCPU, take off about 20% for the extra Render→Supabase network round trip, and treat a browsing user as about one request every 5–10 s.

| Tier | Browse | Concurrent browsing users | Checkout | Door scans |
|---|---|---|---|---|
| Render Standard (1 CPU, 2 GB) + Supabase Pro (Micro) | **Estimate:** ≈700 req/s | ≈3 500–7 000 | ≈60–80 orders/s | ≈200–250 /s |
| Render Pro (2 CPU, 4 GB) + Supabase Pro (Small) | **Estimate:** ≈1 500 req/s | ≈7 500–15 000 | ≈120–150 orders/s | ≈450 /s |
| 3 × Render Pro + Supabase Pro (Medium), with CDN caching (the PR6 header caches anonymous browsing for 15 s) | **Estimate:** 5 000+ req/s, mostly served by the CDN | 25 000+ | ≈250–300 orders/s (limited by the row lock on a hot ticket type) | ≈1 200 /s |

What else limits this:
- **Database connections.** Each API instance holds 12. Supabase Micro allows about 60 direct connections, or about 200 through the pooler (Supavisor), so run at most about 4 instances, or go through the pooler.
- **Surges.** The PR5 waiting room opens at more than 120 checkout attempts per event in 10 s (`SURGE_THRESHOLD`). A 50 000-person drop therefore queues instead of crashing.
- **Door scanning** works offline in the Gate app, so the server only sees sync batches. A 50 000-person stadium at 700 entries a minute is about 12 scans/s, well within every tier above.
- **The free tier** isn't fit for a real on-sale. Even one Pretoria club night with 500 people refreshing at 8 pm would exceed about 6 req/s.
