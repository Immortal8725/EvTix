# Staying up through a big on-sale

Most of these defences switch on before trouble starts.

| Defence | What it does | Switch |
|---|---|---|
| Scheduled waiting room | The organiser (or a super admin) marks the release as a big on-sale (`PUT /organizer/events/{id}/big-onsale`). The room opens 5–120 minutes before the release. Everyone who joins before the release gets a random place (a lottery), and people are then let in at a steady rate (`admitPerMinute`). | Organiser page › Move or cancel › Big on-sale |
| Demand forecast | Every 5 minutes the server scores upcoming events from interest (heat map), waiting list, page views, followers and past buyers. If an event looks hot, it switches the waiting room on and alerts super admins. | Automatic |
| Pre-warm and scale ahead | 30 minutes before a big on-sale the server loads the event and listing paths and scales the API up on Render. It scales back down 2 hours after the release, once the room is empty. | `RENDER_API_KEY`, `RENDER_SERVICE_ID`, `ONSALE_SCALE_UP_INSTANCES` (default 3), `ONSALE_SCALE_DOWN_INSTANCES` (default 1) |
| Edge caching | Event pages are static (ISR, 30 s) on Vercel. Anonymous event JSON carries `s-maxage=30, stale-while-revalidate=300, stale-if-error=3600`. | Automatic on Vercel. Put Cloudflare or any CDN in front of the API to cache the JSON too |
| Early warnings | Every 15 s the server checks p95, error rate, database pool, people waiting and database latency. It warns at 70% of a limit and calls it critical at the limit, by email and in-app to super admins. | Super admin › Ops |
| Bot protection | Big on-sales need a signed device token. Joins and checkouts are rate-limited per device, account and network address. Cloudflare Turnstile is optional. | `TURNSTILE_SECRET` (API) + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (web) |
| Read-only mode | If the database answers slower than 1.5 s twice in a row (or a super admin flips the switch), buying pauses with a friendly message. Browsing comes from the last good copy, and door scanning and sign-in keep working. | Automatic, Super admin › Ops, or `READ_ONLY=true` |
| Surge queue (PR #40) | If an event gets more than 120 checkout attempts in 10 s, the queue opens even if nobody planned for it. | `SURGE_THRESHOLD` |

## Render autoscaling

See `render.yaml`: `minInstances: 1`, `maxInstances: 4`, `targetCPUPercent: 60`.

Keep `maxInstances × 12` (the Hikari pool) below the Supabase connection limit. On Micro that limit is about 60 direct connections. If you need more instances, use the Supabase pooler (Supavisor, port 6543) or a bigger compute size.

## Vercel

Event pages use `export const revalidate = 30`. Vercel serves them from the edge and rebuilds them in the background, so a rush of visitors costs about one API call per page every 30 s.
