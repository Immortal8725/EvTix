# Nearby alerts ("when you change position")

When a buyer travels to a new town, Azantix sends **one** message about upcoming events there that match what they
follow. Off by default.

## What counts as "what you follow"

Strongest reason first (the message shows one reason per event):

1. Events you marked **Interested**
2. **Artists** you follow (tagged on the line-up)
3. **Organisers** you follow
4. Your **campus societies** (society members)
5. **Venues** you follow
6. Your **campus activities** (`users.affiliations`, e.g. choir, soccer) matching the event's activity
7. **Categories** you ticked in Nearby alerts (music, nightlife, church & gospel, community, sport, festivals, comedy)
8. Categories of events you **bought tickets** for before

Left out: events you already have a paid ticket for, events you organise, events already sent to you, cancelled
events, and anything more than 30 days away. Students-only events go only to verified students of that campus (the
same `CampusAccess` rule as the event page), checked on the server. Gate and door staff logins (`staff`, `scanner`,
`supervisor`, `box_office`) get no alerts.

External listings (`listingType=external`) say **"Tickets sold elsewhere (Tickets on …)"** in the message, never that
Azantix sells them.

## Where an event counts as "near"

Radius 10, 30 (default), 50 or 100 km around the buyer's 5 km cell. An event with a pin uses the pin. An event with no
pin (most of today's 292 Pretoria external listings) uses its town centre, so Pretoria events count for anyone near
Pretoria. An unknown town only matches when it is the buyer's own town. Nothing is guessed.

## What counts as a move

- The first area after switching on is a **baseline**: no message.
- A different nearest town, or a cell 20 km or more away, is a move.
- At most **1 message per move** and **3 in 24 hours**, at most **5 events** per message, and **never the same event
  twice** (`nearby_alert_sent` primary key). The digest is claimed with a conditional update first, so two reports at
  the same moment never send two messages.

## POPIA

- Opt-in toggle with the explanation on screen. `consent_at` is recorded; switching off clears it and the area.
- The phone/browser rounds to a 0.05 degree (~5 km) cell **before** sending; the server rounds again and keeps only the
  nearest town name + cell + `area_changed_at`. Each new area overwrites the last: there is no location history.
- `DELETE /api/v1/me/nearby-alerts` (button "Delete my area and alert history") removes settings, area, sent-list,
  daily counter and push tokens. Account deletion does the same.
- Daily counter rows hold no place, only a time and a count. Housekeeping deletes them after 2 days, and sent-list rows
  a day after the event.

## API (signed in)

| Method | Path | |
|---|---|---|
| GET | `/api/v1/me/nearby-alerts` | settings, area label, consent text, limits |
| PUT | `/api/v1/me/nearby-alerts` | `{enabled, radiusKm, categories[]}` (left-out fields keep their value) |
| DELETE | `/api/v1/me/nearby-alerts` | delete everything this feature holds |
| POST | `/api/v1/me/nearby-alerts/position` | `{lat, lng}` (rounded) or `{city}` → `{moved, area, digest:{sent, reason}}` |
| POST | `/api/v1/me/push-tokens` | `{token, platform: android|ios|web}` |
| DELETE | `/api/v1/me/push-tokens` | `{token}` or no body for all |

`digest.reason` is one of `first_area`, `same_area`, `rate_limited`, `no_matches`, `not_a_buyer`.

Messages land in the in-app inbox (`notification_logs`, template `nearby_digest`): web **Messages > Inbox**
(`/account/notifications`) and the app's **Account > Nearby alerts** screen.

## Clients

- **Flutter**: `AreaWatcher` checks once each time the app comes to the foreground and listens for 5 km moves while it
  is open (low accuracy). It never asks for permission itself; the settings screen asks once when you switch on.
  **No background tracking**: that needs "Allow all the time" location (Android `ACCESS_BACKGROUND_LOCATION`, iOS
  "Always" + `UIBackgroundModes: location`), which Play and the App Store review strictly and which this feature does
  not need. Opening the app in a new town triggers the alert.
- **Web**: on each visit, if you switched it on and the browser already allows location, compares the rounded cell
  with the last one in `localStorage` and reports a 20 km move. It never pops a permission prompt on a visit.

## Push (needs keys from Sandile)

Push is wired but **off** until both of these are set on the Render API service:

- `FCM_PROJECT_ID`: the Firebase project ID.
- `FCM_SERVICE_ACCOUNT_JSON`: the full JSON of a Google service account with the **Firebase Cloud Messaging API
  Admin** role (Firebase console > Project settings > Service accounts > Generate new private key). Paste as a secret
  env var; it is never logged or returned.

Until then `pushReady` is `false` and messages go to the inbox only. To actually get device tokens the apps also need:

- **Android**: `google-services.json` for applicationId `za.co.azantix.buyer` and the
  `firebase_core` + `firebase_messaging` packages, then `POST /api/v1/me/push-tokens` with the FCM token.
- **iOS**: `GoogleService-Info.plist` for bundle `za.co.azantix.buyer`, an APNs auth key (.p8) uploaded in Firebase, and the Push Notifications
  capability.
- **Web push** (optional): a Firebase web app config and a VAPID key pair (Firebase > Cloud Messaging > Web Push
  certificates).

Those Firebase packages are not added yet, because the Android build fails at start-up without
`google-services.json`.

## Town list

There is one list of town centres: `za.vula.api.campus.CityCentroids`. The all-locations map (V58) and these alerts
both use it, so a town added there is known to both. Migration order is V58 (heat map) then V59 (this).
