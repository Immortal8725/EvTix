#!/usr/bin/env python3
"""Oversell check: many buyers race for the last tickets. Passes when sold <= stock.

  python3 loadtest/oversell.py --api http://localhost:8080 --event <eventId> --type <ticketTypeId> \
      --tokens tokens.txt --requests 200 --workers 50

tokens.txt holds one buyer access token per line (never commit it). Standard library only.
"""
import argparse, concurrent.futures as cf, json, time, urllib.request, urllib.error, statistics

def call(api, path, token=None, body=None, method="GET"):
    req = urllib.request.Request(api + path, method=method, data=None if body is None else json.dumps(body).encode())
    req.add_header("content-type", "application/json")
    if token: req.add_header("authorization", "Bearer " + token)
    t = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}"), time.perf_counter() - t
    except urllib.error.HTTPError as e:
        return e.code, {}, time.perf_counter() - t

def stock(api, event, ttype):
    _, ev, _ = call(api, f"/api/v1/events/{event}")
    for tt in ev.get("ticketTypes", []):
        if tt.get("id") == ttype: return tt.get("quantityAvailable")
    return None

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--api", required=True); p.add_argument("--event", required=True); p.add_argument("--type", required=True)
    p.add_argument("--tokens", required=True); p.add_argument("--requests", type=int, default=200); p.add_argument("--workers", type=int, default=50)
    a = p.parse_args()
    tokens = [l.strip() for l in open(a.tokens) if l.strip()]
    before = stock(a.api, a.event, a.type)
    body = {"eventId": a.event, "items": [{"ticketTypeId": a.type, "quantity": 1}]}
    with cf.ThreadPoolExecutor(a.workers) as ex:
        res = list(ex.map(lambda i: call(a.api, "/api/v1/orders", tokens[i % len(tokens)], body, "POST"), range(a.requests)))
    after = stock(a.api, a.event, a.type)
    codes = {}
    for c, _, _ in res: codes[c] = codes.get(c, 0) + 1
    ok = codes.get(200, 0) + codes.get(201, 0)
    lat = sorted(r[2] for r in res)
    print(json.dumps({"stockBefore": before, "stockAfter": after, "ordersAccepted": ok, "statusCodes": codes,
                      "p50ms": round(statistics.median(lat) * 1000), "p95ms": round(lat[int(len(lat) * .95) - 1] * 1000)}, indent=2))
    sold = (before or 0) - (after or 0)
    if after is not None and (after < 0 or ok > (before or 0) or sold != ok):
        print("FAIL: oversold or stock mismatch"); raise SystemExit(1)
    print("PASS: no oversell")

if __name__ == "__main__":
    main()
