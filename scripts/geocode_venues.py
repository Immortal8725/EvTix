#!/usr/bin/env python3
"""
Find map points for upcoming Azantix events that have no lat/lng (the external listings, mostly).

Safe by design:
  * It only READS the public API (GET /api/v1/events). It never writes to the live database.
  * Default mode is --dry-run: it only counts how many upcoming events have or lack coordinates.
  * --geocode looks each distinct venue up on OpenStreetMap Nominatim (max 1 request a second, results cached on
    disk, so a re-run asks nothing twice) and writes two files you can review:
        geocode-report.csv   one row per event: exact (with the matched place) or city-centre fallback
        backfill.sql         UPDATE statements to run yourself, in one transaction, after you have read the report
  * A coordinate is only accepted when the match is a real place (a venue, building or street, not a whole suburb or
    town) AND sits inside South Africa AND within --max-km of the event's city centre. Anything else is left as a
    city-centre fallback, which the map uses for the heat layer only. Nothing is ever invented.
  * Events that already have a point are never touched (the SQL has "AND lat IS NULL").

Usage:
  python3 scripts/geocode_venues.py                       # dry-run counts only
  python3 scripts/geocode_venues.py --geocode             # look venues up, write report + SQL
  python3 scripts/geocode_venues.py --geocode --limit 10  # try a few first
Output goes to ./geocode-out/ (git-ignored). Once you are happy with geocode-report.csv:
  psql "$DATABASE_URL" -f geocode-out/backfill.sql
"""
import argparse
import collections
import csv
import datetime as dt
import difflib
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request

API = "https://azantix-test-api.onrender.com"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
UA = "AzantixVenueGeocoder/1.0 (+https://www.azantix.co.za; one-off backfill, cached, 1 request per second)"

# Same city centres as api/.../campus/CityCentroids.java (fallback and sanity check only).
CENTRES = {
    "johannesburg": (-26.2041, 28.0473), "pretoria": (-25.7479, 28.2293), "cape town": (-33.9249, 18.4241),
    "durban": (-29.8587, 31.0218), "soweto": (-26.2678, 27.8585), "alexandra": (-26.1036, 28.0969),
    "sandton": (-26.1076, 28.0567), "centurion": (-25.8603, 28.1894), "midrand": (-25.9992, 28.1263),
    "soshanguve": (-25.5195, 28.0993), "gqeberha": (-33.9608, 25.6022), "bloemfontein": (-29.0852, 26.1596),
    "east london": (-33.0153, 27.9116), "pietermaritzburg": (-29.6006, 30.3794), "polokwane": (-23.9045, 29.4689),
    "mbombela": (-25.4753, 30.9694), "stellenbosch": (-33.9321, 18.8602),
}
ALIASES = {"tshwane": "pretoria", "joburg": "johannesburg", "port elizabeth": "gqeberha", "nelspruit": "mbombela"}
# A match must sit in the right municipality, so "Hlanganani Street" in Soshanguve is not taken from Sandton.
MUNICIPALITY = {"pretoria": ("tshwane",), "johannesburg": ("johannesburg",), "cape town": ("cape town",),
                "durban": ("ethekwini", "durban"), "soweto": ("johannesburg",), "sandton": ("johannesburg",)}
SA_BOX = (-35.2, -21.9, 16.3, 33.1)  # south, north, west, east


def ck(city):
    k = (city or "").strip().lower()
    return ALIASES.get(k, k)


def km(a, b):
    r = 6371.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    d1, d2 = p2 - p1, math.radians(b[1] - a[1])
    h = math.sin(d1 / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d2 / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def upcoming(e, now):
    end = e.get("endDateTime") or e.get("startDateTime")
    try:
        return dt.datetime.fromisoformat(end.replace("Z", "+00:00")) >= now
    except Exception:
        return False


def has_point(e):
    return e.get("lat") is not None and e.get("lng") is not None


POSTCODE = re.compile(r"^\d{4}$")
COUNTRY = {"south africa", "za", "gauteng", "rsa"}


STREETISH = re.compile(r"\b(street|st|str|road|rd|avenue|ave|drive|dr|lane|crescent|cres|way|boulevard|blvd|close|straat|weg|laan|rylaan|plein)\b|\d", re.I)


def street_parts(parts):
    """Only the parts that look like a street or a number. A bare suburb or city is not an address."""
    return [p for p in parts if STREETISH.search(p)]


def main_street_word(parts):
    """The distinctive word of the first street, for example 'Pretorius' from '320 Pretorius Street'."""
    for p in street_parts(parts):
        words = [w for w in norm(re.sub(r"^\d+[A-Za-z]?\s+", "", p)) if not STREETISH.fullmatch(w) and not w.isdigit() and len(w) > 2]
        if words:
            return words[0]
    return ""


def address_parts(e):
    """The address split into useful parts: no postcodes, no country, no repeat of the city or venue name."""
    name = (e.get("venueName") or "").strip().lower()
    city = (e.get("city") or "").strip().lower()
    out = []
    for part in (e.get("venueAddress") or "").split(","):
        p = part.strip().rstrip(".")
        low = p.lower()
        if not p or POSTCODE.match(p) or low in COUNTRY or low == name or low.startswith("http"):
            continue
        if re.fullmatch(r"[23456789CFGHJMPQRVWX]{4}\+[23456789CFGHJMPQRVWX]{2,3}", p.upper()):
            continue  # a Plus Code is not something Nominatim reads
        if p not in out:
            out.append(p)
    # the trailing "city" repeat some sources add
    while len(out) > 1 and out[-1].lower() == city:
        out.pop()
    return out


def queries(e, centre):
    """(query, bounded box or None), most specific first. A venue name finds a stadium or theatre; a street finds
    a street. The boxed searches only look within about 50 km of the event's city centre."""
    name = (e.get("venueName") or "").strip()
    city = (e.get("city") or "").strip()
    parts = address_parts(e)
    box = None
    if centre:
        box = (centre[1] - 0.55, centre[0] + 0.45, centre[1] + 0.55, centre[0] - 0.45)  # left, top, right, bottom
    short_name = re.split(r"\s[-–—]\s|,", name)[0].strip()
    out = []
    has_street = bool(street_parts(parts))
    if name and has_street:
        out.append((f"{name}, {', '.join(parts[:3])}", None, "addr"))
    if name:
        out.append((f"{name}, {city}, South Africa", None, "name"))
        if box:
            out.append((name, box, "name"))
            if short_name and short_name != name:
                out.append((short_name, box, "name"))
    if has_street:
        out.append((", ".join(parts[:3] + [city]), None, "addr"))
        street = re.sub(r"^\d+[A-Za-z]?\s+", "", parts[0])
        if street != parts[0] and len(parts) > 1:
            out.append((", ".join([street] + parts[1:3] + [city]), None, "addr"))
    seen, uniq = set(), []
    for q, bx, kind in out:
        if (q, bx) not in seen and q.strip():
            seen.add((q, bx))
            uniq.append((q, bx, kind))
    return uniq


def norm(t):
    return re.sub(r"[^a-z0-9 ]+", " ", (t or "").lower()).split()


def name_matches(hit, venue_name):
    """A search by venue name only counts when the place found really carries that name (or most of it)."""
    found = " ".join(norm(hit.get("name") or ""))
    short = re.split(r"\s[-–—]\s|,", venue_name)[0]
    for want in {" ".join(norm(venue_name)), " ".join(norm(short))}:
        if not found or not want:
            continue
        a, b = want.split(), found.split()
        small, big = (a, b) if len(a) <= len(b) else (b, a)
        # one name inside the other only counts when it is most of it ("Backyard" is not "Kenefick Park Backyard Cricket Stadium")
        if (want in found or found in want) and len(small) / max(1, len(big)) >= 0.6:
            return True
        if difflib.SequenceMatcher(None, want, found).ratio() >= 0.7:
            return True
    return False


def accept(hit, centre, max_km, city=""):
    """A real place, inside South Africa, near the event's city. Returns (ok, why)."""
    lat, lng = float(hit["lat"]), float(hit["lon"])
    s, n, w, ea = SA_BOX
    if not (s <= lat <= n and w <= lng <= ea):
        return False, "outside South Africa"
    if int(hit.get("place_rank", 0)) < 25:
        return False, f"only a {hit.get('addresstype') or hit.get('type')} (too coarse for a venue pin)"
    muni = MUNICIPALITY.get(ck(city))
    if muni and not any(m in (hit.get("display_name") or "").lower() for m in muni):
        return False, "found in a different municipality"
    if centre and km(centre, (lat, lng)) > max_km:
        return False, f"{km(centre, (lat, lng)):.0f} km from {max_km:.0f} km limit around the city"
    return True, "ok"


def lookup(q, box, cache, state):
    ckey = q if box is None else q + " |box " + ",".join(f"{v:.3f}" for v in box)
    if ckey in cache:
        return cache[ckey]
    wait = 1.1 - (time.time() - state["last"])
    if wait > 0:
        time.sleep(wait)
    params = {"q": q, "format": "jsonv2", "limit": 3, "countrycodes": "za", "addressdetails": 0}
    if box is not None:
        params["viewbox"] = ",".join(f"{v:.4f}" for v in box)
        params["bounded"] = 1
    url = NOMINATIM + "?" + urllib.parse.urlencode(params)
    try:
        res = get_json(url)
    except Exception as ex:  # network trouble is not "no result": do not cache it
        print(f"  lookup failed ({ex}); skipping for now", file=sys.stderr)
        state["last"] = time.time()
        return None
    state["last"] = time.time()
    cache[ckey] = res
    return res


def sql_str(s):
    return "'" + (s or "").replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default=API)
    ap.add_argument("--geocode", action="store_true", help="look venues up and write the report and SQL (default: dry-run counts only)")
    ap.add_argument("--limit", type=int, default=0, help="only the first N distinct venues")
    ap.add_argument("--max-km", type=float, default=45.0, help="reject a match farther than this from the event's city centre")
    ap.add_argument("--out", default="geocode-out", help="folder for the report, the SQL and the lookup cache")
    ap.add_argument("--cache", default=None, help="default: <out>/geocode-cache.json")
    a = ap.parse_args()

    now = dt.datetime.now(dt.timezone.utc)
    data = get_json(a.api.rstrip("/") + "/api/v1/events")["events"]
    up = [e for e in data if upcoming(e, now) and (e.get("country") in (None, "", "ZA"))]
    have = [e for e in up if has_point(e)]
    lack = [e for e in up if not has_point(e)]
    venues = collections.OrderedDict()
    for e in lack:
        venues.setdefault(((e.get("venueName") or "").strip().lower(), (e.get("venueAddress") or "").strip().lower(), ck(e.get("city"))), []).append(e)

    print(f"Published events returned: {len(data)}  (upcoming South African: {len(up)})")
    print(f"  with coordinates:    {len(have)}")
    print(f"  without coordinates: {len(lack)}  in {len(venues)} distinct venues")
    by_city = collections.Counter((e.get("city") or "?") for e in lack)
    for c, n in by_city.most_common():
        known = "city centre known" if ck(c) in CENTRES else "city centre NOT known (would be left off the map)"
        print(f"    {c}: {n}  [{known}]")
    if not a.geocode:
        print("\nDry run only. Nothing was looked up and nothing was written. Add --geocode to build the report and SQL.")
        return

    os.makedirs(a.out, exist_ok=True)
    a.cache = a.cache or os.path.join(a.out, "geocode-cache.json")
    cache = {}
    if os.path.exists(a.cache):
        cache = json.load(open(a.cache))
    state = {"last": 0.0}
    items = list(venues.items())
    if a.limit:
        items = items[: a.limit]
    rows, sql = [], []
    for i, (key, evs) in enumerate(items, 1):
        e0 = evs[0]
        centre = CENTRES.get(ck(e0.get("city")))
        found, why = None, "no match"
        for q, box, kind in queries(e0, centre):
            res = lookup(q, box, cache, state)
            if res is None:
                why = "lookup failed"
                break
            for hit in res:
                ok, reason = accept(hit, centre, a.max_km, e0.get("city"))
                if ok and kind == "addr":
                    word = main_street_word(address_parts(e0))
                    shown = " ".join(norm(hit.get("display_name") or ""))
                    if word and not re.search(rf"\b{re.escape(word)} (street|st|road|rd|avenue|ave|drive|dr|lane|crescent|cres|way|boulevard|blvd|close|straat|weg|laan)\b", shown):
                        ok, reason = False, f"found a place that is not on {word.title()} street"
                if ok and kind == "name" and not name_matches(hit, e0.get("venueName") or ""):
                    ok, reason = False, f"found {hit.get('name') or hit.get('type')!r}, which is not the venue name"
                if ok:
                    found = (hit, q)
                    break
                why = reason
            if found:
                break
        json.dump(cache, open(a.cache, "w"), indent=1)
        tag = "exact" if found else "city-centre"
        print(f"[{i}/{len(items)}] {tag:11} {e0.get('venueName')!r} -> {found[0]['display_name'][:70] if found else why}")
        for e in evs:
            row = {"slug": e["slug"], "title": e["title"], "city": e.get("city"), "venueName": e.get("venueName"),
                   "venueAddress": e.get("venueAddress"), "result": tag, "match_level": "", "lat": "", "lng": "", "matched": "", "query": "", "why_not": ""}
            if found:
                hit, q = found
                lat, lng = round(float(hit["lat"]), 6), round(float(hit["lon"]), 6)
                level = "venue" if name_matches(hit, e0.get("venueName") or "") else "street"
                note = f"OSM {hit['osm_type']}/{hit['osm_id']} ({level}): {hit['display_name']}"[:300]
                row.update(lat=lat, lng=lng, matched=hit["display_name"], query=q, match_level=level)
                sql.append(f"UPDATE events SET lat = {lat}, lng = {lng}, geo_source = 'geocoded', geo_note = {sql_str(note)} "
                           f"WHERE id = '{e['id']}' AND lat IS NULL AND lng IS NULL;  -- {e['slug']}")
            else:
                row["why_not"] = why
            rows.append(row)

    os.makedirs(a.out, exist_ok=True)
    rep = os.path.join(a.out, "geocode-report.csv")
    with open(rep, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    sqlp = os.path.join(a.out, "backfill.sql")
    with open(sqlp, "w") as f:
        f.write("-- Generated by scripts/geocode_venues.py. Read geocode-report.csv first. Review, then run once.\n")
        f.write("-- Only fills events that have no point. Venues Nominatim could not place well are left alone (city-centre heat only).\n")
        f.write("BEGIN;\n" + "\n".join(sql) + "\nCOMMIT;\n")
    exact = sum(1 for r in rows if r["result"] == "exact")
    venue = sum(1 for r in rows if r["match_level"] == "venue")
    print(f"\nEvents: {len(rows)}  exact: {exact} ({venue} the venue itself, {exact - venue} its street)  city-centre fallback: {len(rows) - exact}")
    print(f"Wrote {rep} and {sqlp}. Nothing was written to any database.")


if __name__ == "__main__":
    main()
