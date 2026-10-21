# Load tests

- `browse.k6.js` ramps to 1 000 virtual buyers browsing events. It fails if more than 1% of requests error or p95 goes over 800 ms.
- `oversell.py` races many buyers for the last tickets of one ticket type. It fails if a single ticket is oversold. Standard library only.

Watch `/actuator/health` (the `checkout` component tracks database latency) and `/api/v1/super/ops/metrics` (super admin) while a test runs.
When one event gets more than 120 checkout attempts in 10 seconds, the fair queue switches on by itself.
Only run against production with the organiser's say-so: the oversell test creates real holds, which expire after the hold time.
