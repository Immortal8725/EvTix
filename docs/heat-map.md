# Heat map: all locations

The buyer map (web `/campus/nearby`, Flutter Nearby screen) opens on **every upcoming published event in South Africa**.
Allowing location is optional. Near me, My saved city and a City picker narrow the same data.

## How an event is placed

`GET /api/v1/events/map` (public, read-only) returns one small row per upcoming, published, not-cancelled South African
event the viewer may see (campus-only events follow the same rules as the event list). Each row says how it was placed:

| precision | meaning | pin? | heat? |
| --- | --- | --- | --- |
| `exact` | an organiser's pin, or a point found from the venue (`events.geo_source` = `pin` or `geocoded`) | yes | yes |
| `city` | no point, so the city centre (`CityCentroids`), worked out when the map is read and never stored | no | yes |
| not on the map | no point and a city we have no centre for (counted as `unmapped`) | no | no |

A point that is `0,0`, or outside South Africa on a ZA event, is not trusted and falls back to the city centre.

## Giving external listings real points (one-off backfill)

The 292 Pretoria external listings were loaded without lat/lng. Nothing is invented: `scripts/geocode_venues.py` only
reads the public API and asks OpenStreetMap Nominatim (1 request a second, cached on disk).

```bash
python3 scripts/geocode_venues.py                 # dry run: counts events with and without a point
python3 scripts/geocode_venues.py --geocode       # looks venues up; writes geocode-out/geocode-report.csv and backfill.sql
# read geocode-report.csv, then, once, against the real database:
psql "$DATABASE_URL" -f geocode-out/backfill.sql
```

A match is only used when it is a real place (venue or street), inside South Africa, inside the right municipality,
within 45 km of the city centre, and (for a name search) the place found carries that name. Everything else stays at the
city centre for the heat layer. The SQL only touches rows where `lat IS NULL AND lng IS NULL`, so organiser pins are never
overwritten.

Screenshots in `docs/heat-map/screenshots` are from a local copy of the live data (see the PR description).
