# Vula

South African (then Lagos, then Nairobi) event ticketing. Same Spring Boot + Go scan + Next.js core as before — now with **live PSP adapters**, **Twilio WhatsApp**, **signed wallet passes**, **Expo native apps**, and a **Kafka / ClickHouse / WebSocket** analytics plane.

## What works in the browser today

Open [http://127.0.0.1:43123](http://127.0.0.1:43123). OTP `123456`.

Phases 1–4 of the product (holds, QR, NFC sim, marketplace, campus, stokvels, ZA/NG/KE) are unchanged.

## Money & comms (this slice)

Architecture is **not** split. Spring still owns orders. What changed is the edge:

| Currency | PSP | Methods | Signed webhook |
| --- | --- | --- | --- |
| ZAR | Peach Payments | Card, Capitec Pay, 1Voucher (plus EFT / SnapScan / PayJustNow on the same checkout) | `POST /api/v1/webhooks/peach` |
| NGN | Paystack | Card / transfer | `POST /api/v1/webhooks/paystack` |
| KES | M-Pesa Daraja | STK Push | `POST /api/v1/webhooks/mpesa` |

The old `/payments/mock/complete` path is gone. Sandbox settles via `/payments/demo/complete` **only while keys are empty or `VULA_DEMO=true`**. Set keys + `VULA_DEMO=false` and only a verified webhook can mark an order paid.

Platform fee on a R350 GA is **R14.00** (3% + R3.50), which covers the ~R0.14 Twilio WhatsApp confirmation. Templates to submit to Meta: [`docs/whatsapp-templates.md`](docs/whatsapp-templates.md).

Wallet JSON is still issued immediately. Real `.pkpass` / Google JWT need certs in `secrets/` and the Node signer on :18082 (`passkit-generator`). See [`docs/live-keys.md`](docs/live-keys.md).

## Native apps

| App | Path |
| --- | --- |
| Gate scanner (QR, NTAG216, CRDT mesh) | `mobile/scanner` |
| Buyer super-app (tickets, stokvels, 1km Orbit geofence) | `mobile/buyer` |

Scanner mesh: first-scan-wins CRDT over the live-gate WebSocket hub on venue Wi-Fi. RxDB + WebRTC hook is in `mobile/scanner/src/rxdb.js` for a custom dev client.

## Kafka & ClickHouse

`docker compose up -d` brings **Redpanda** (`127.0.0.1:19092`) and **ClickHouse** (`:18123`). Spring publishes `ticket.purchased` and `gate.scanned`. `live/` (Fastify :18083) consumes Kafka **and** Redis streams, writes ClickHouse, and pushes Nomsa’s live gate over WebSocket. Without Docker, Redis streams still feed the live-gate so the dashboard does not hammer Postgres.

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

Copy [`.env.example`](.env.example) when you have Peach / Paystack / Daraja / Twilio / Apple / Google keys.

## Demo accounts (OTP `123456`)

| Phone | Role |
| --- | --- |
| 0822222222 | Buyer Thabo |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · PIN `123456` |
| 0825555555 | Vendor Braam Sound Co-op |

NFC: `NFC-VLATHABO1`. Codes: `BRAAM20`, `VULA50`, `THABO2222`.
