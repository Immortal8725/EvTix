# Simulated 100 000-person on-sale (local, 21 Oct 2026)

**Setup:** one laptop-class box running the API (1 JVM) and Postgres 16 side by side. 100 000 people were seeded into the waiting room for one event as early joiners, each with a lottery place (`loadtest/onsale_100k_seed.sql`). Release was 60 s later at **6 000 people per minute**. k6 (`loadtest/onsale_100k.js`) sent a steady **500 requests/s** for 170 s:

- 60% "where am I in line"
- 20% on-sale info
- 20% event listing

## Results

| What | Result |
|---|---|
| Room opened on schedule | Yes. The server clock opened it without anyone pressing a button |
| People let in | **1 000 every 10 s**, steady at 6 000 per minute, exactly as configured (log below) |
| "Where am I" / on-sale info, p95 | **12 ms** (median 9 ms, worst 278 ms) with 100 000 people waiting |
| Requests served | 85 007 at 500/s, 0.00% failed (the 3 non-2xx were k6 setup joins by demo accounts that were already admitted) |
| Errors in API log | 0 |
| Time to let all 100 000 in | 16 min 40 s at 6 000/min (organiser setting; the forecast suggests a rate from stock) |

Admission log, times in SAST (waiting / let in):

```
21:36:58  room open   100000 / 0
21:37:39  release     99000 / 1000
21:38:39              93000 / 7000
21:39:35              88000 / 12000
```

**Why checkout stays safe:** only people who have been let in can check out, so the checkout rate is capped at the admission rate (100 per second here). That is half the ~210 orders/s this box handled in `CAPACITY.md`. Everyone else only makes cheap index-backed reads, which edge caching (ISR + `s-maxage`) mostly keeps off the API.

## Bugs this run found and fixed

1. The hold reaper ran outside a transaction (`No active transaction`), so expired holds never gave their tickets back. This was already there before this work.
2. Once fixed, the reaper had 30 000 old holds to clear in one pass, and it held Spring's only scheduler thread, so the waiting-room clock never ran. Now the reaper clears 200 holds per pass, and the background jobs have their own 4-thread pool.

*Estimate:* each extra API instance adds about the same polling headroom, since state lives in Postgres. The DB connection budget is the real ceiling (see `docs/scaling.md`).
