# Azantix

South African (then Lagos, then Nairobi) event ticketing. Spring Boot + Go scan + Next.js, with live PSP adapters, Twilio WhatsApp, signed wallet passes, Expo apps, and a Kafka / ClickHouse live-gate.

The product was called EvTix. The public name is now Azantix, on [azantix.co.za](https://azantix.co.za). This repository stays [Immortal8725/EvTix](https://github.com/Immortal8725/EvTix). Android application ids and iOS bundle ids are still `za.evtix.evtix_buyer`, `za.evtix.evtixBuyer`, and the Expo ids `za.evtix.expo.buyer` / `za.evtix.expoBuyer`, so a store listing keeps its identity. Java packages, the Go module, database tables, and Flyway history are unchanged.

The public origin defaults to `https://azantix.co.za` (`PUBLIC_WEB_URL`, `NEXT_PUBLIC_SITE_URL`). `support@azantix.co.za` and `noreply@azantix.co.za` are placeholders until those mailboxes exist (`SUPPORT_EMAIL`, `MAIL_FROM`).

## What works in the browser today

Open [http://127.0.0.1:43123](http://127.0.0.1:43123). Sign-in codes are sent by SMS, expire after 5 minutes, and are not shown on the login page.

Holds, QR, NFC, marketplace, campus, stokvels, ZA/NG/KE rails.

## Money & comms

Spring still owns orders.

| Currency | PSP | Methods | Signed webhook |
| --- | --- | --- | --- |
| ZAR | Peach Payments | Card, Capitec Pay, EFT, SnapScan, 1Voucher | `POST /api/v1/webhooks/peach` |
| NGN | Paystack | Card / transfer | `POST /api/v1/webhooks/paystack` |
| KES | M-Pesa Daraja | STK Push | `POST /api/v1/webhooks/mpesa` |

`/payments/demo/complete` cannot mark an order paid. Checkout shows only the rails for the event country. If merchant keys are missing, payment is not configured. An order stays unpaid until a signed Peach, Paystack, or M-Pesa webhook.

Platform fee on a R350 GA is **R14.00** (3% + R3.50), covering ~R0.14 WhatsApp. Templates: [`docs/whatsapp-templates.md`](docs/whatsapp-templates.md).

Wallet JSON is issued immediately. Real `.pkpass` / Google JWT need certs in `secrets/` and the signer on :18082. See [`docs/live-keys.md`](docs/live-keys.md).

## Native apps

| App | Path |
| --- | --- |
| Gate scanner (QR, NTAG216, CRDT mesh) | `mobile/scanner` |
| Buyer app (Expo, stays until the Flutter app matches it) | `mobile/buyer` |
| Buyer app (Flutter) | `mobile/flutter` |

## Kafka & ClickHouse

`docker compose up -d` — Redpanda `:19092`, ClickHouse `:18123`. Spring publishes `ticket.purchased` and `gate.scanned`. `live/` on :18083 consumes Kafka and Redis streams. The web live view connects only when `NEXT_PUBLIC_LIVE_URL` is set (for example `http://localhost:18083` locally, an `https://` host, or a same-host path such as `/live-hub`); otherwise it polls the API.

## Run locally

Java 21, Go 1.22+, Node 22, PostgreSQL 16, Redis.

```bash
cd live && npm install && cd ../wallet && npm install && cd ..
./scripts/dev.sh
```

| Port | Service |
| --- | --- |
| 43123 | Next.js |
| 18080 | Spring Boot |
| 18081 | Go scan |
| 18082 | Wallet signer |
| 18083 | Live-gate WebSocket |

Copy [`.env.example`](.env.example) when you have merchant keys.

## Seeded accounts

One-time codes are not a shared demo OTP. The gate PIN below is local seed data, not shown on the sign-in screen.

| Phone | Role |
| --- | --- |
| 0822222222 | Buyer Thabo |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · seeded PIN `123456` |
| 0825555555 | Vendor Braam Sound Co-op |

NFC: `NFC-VLATHABO1`. Codes: `BRAAM20`, `EVTIX50`, `THABO2222`.
