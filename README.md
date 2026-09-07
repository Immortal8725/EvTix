# EvTix

South African (then Lagos, then Nairobi) event ticketing. Spring Boot + Go scan + Next.js, with live PSP adapters, Twilio WhatsApp, signed wallet passes, Expo apps, and a Kafka / ClickHouse live-gate.

GitHub: [Immortal8725/EvTix](https://github.com/Immortal8725/EvTix).

## What works in the browser today

Open [http://127.0.0.1:43123](http://127.0.0.1:43123). OTP `123456`.

Holds, QR, NFC, marketplace, campus, stokvels, ZA/NG/KE rails.

## Money & comms

Spring still owns orders.

| Currency | PSP | Methods | Signed webhook |
| --- | --- | --- | --- |
| ZAR | Peach Payments | Card, Capitec Pay, 1Voucher (plus EFT / SnapScan / PayJustNow) | `POST /api/v1/webhooks/peach` |
| NGN | Paystack | Card / transfer | `POST /api/v1/webhooks/paystack` |
| KES | M-Pesa Daraja | STK Push | `POST /api/v1/webhooks/mpesa` |

Sandbox settles via `/payments/demo/complete` while keys are empty or `VULA_DEMO=true`.

Platform fee on a R350 GA is **R14.00** (3% + R3.50), covering ~R0.14 WhatsApp. Templates: [`docs/whatsapp-templates.md`](docs/whatsapp-templates.md).

Wallet JSON is issued immediately. Real `.pkpass` / Google JWT need certs in `secrets/` and the signer on :18082. See [`docs/live-keys.md`](docs/live-keys.md).

## Native apps

| App | Path |
| --- | --- |
| Gate scanner (QR, NTAG216, CRDT mesh) | `mobile/scanner` |
| Buyer app (tickets, stokvels, 1km Orbit geofence) | `mobile/buyer` |

## Kafka & ClickHouse

`docker compose up -d` — Redpanda `:19092`, ClickHouse `:18123`. Spring publishes `ticket.purchased` and `gate.scanned`. `live/` on :18083 consumes Kafka and Redis streams.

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

## Demo accounts (OTP `123456`)

| Phone | Role |
| --- | --- |
| 0822222222 | Buyer Thabo |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · PIN `123456` |
| 0825555555 | Vendor Braam Sound Co-op |

NFC: `NFC-VLATHABO1`. Codes: `BRAAM20`, `EVTIX50`, `THABO2222`.
