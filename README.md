# Vula

South African event ticketing. Sell tickets, deliver them on WhatsApp, and scan at the gate when the venue has no signal.

This repo is the **Phase 1 MVP** — not the 20-service end-state. Spring Boot owns business logic. Go owns QR validation. Next.js is the buyer site, organiser desk, and PWA scanner.

## What works today

- Phone OTP login (demo OTP `123456`)
- Event creation with GA / VIP / Early Bird
- Atomic ticket holds (10 minutes) + mock SA payments (card, Ozow EFT, Capitec Pay, SnapScan)
- WhatsApp + email confirmation logs
- Rotating HMAC QR tickets
- Offline-capable web scanner with duplicate detection
- Split group payments, waitlist, refunds, 24h payout ledger
- Organiser dashboard and admin organiser approval

## Stack

| Piece | Why |
| --- | --- |
| Next.js (TypeScript) | Buyer + organiser web, SEO event pages, PWA scanner |
| Spring Boot 4 / Java 21 | Users, events, orders, money, refunds, payouts |
| Go | Gate scans, QR crypto, offline cache |
| PostgreSQL 16 | Tickets and money |
| Redis | Hold timers + scan de-dupe |

Native iOS/Android, Kafka, NFC, marketplace, and AI are **not** in this slice. Start here, extract services when volume forces it.

## Run locally

You need Java 21, Go 1.22+, Node 22, PostgreSQL, Redis.

```bash
sudo -u postgres psql -c "CREATE USER vula WITH PASSWORD 'vula_dev' SUPERUSER;"
sudo -u postgres psql -c "CREATE DATABASE vula OWNER vula;"
redis-server --daemonize yes
chmod +x scripts/dev.sh
./scripts/dev.sh
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

| Port | Service |
| --- | --- |
| 43123 | Next.js |
| 18080 | Spring Boot API |
| 18081 | Go scan service |

## Demo accounts

OTP is always `123456`.

| Phone | Role |
| --- | --- |
| 0822222222 | Buyer Thabo (already has a ticket `VLATHABO1`) |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · PIN `123456` |

## Fees

3% + R2 per ticket, shown before pay. Organisers can absorb the fee. Payouts sit in a rolling 24-hour queue.

## What’s next (do not build yet)

Promo codes, Wallet passes, official resale, heat maps, more rails (1Voucher live), then marketplace / NFC / AI — in that order.
