# Vula

South African event ticketing. Sell tickets, deliver them on WhatsApp, and scan at the gate when the venue has no signal.

This repo is **Phase 1 MVP + Phase 2 growth** on one Spring Boot service — not the 20-service end-state. Spring Boot owns business logic. Go owns QR validation. Next.js is the buyer site, organiser desk, and PWA scanner.

## What works today

- Phone OTP login (demo OTP `123456`)
- Event creation with GA / VIP / Early Bird
- Atomic ticket holds (10 minutes) + mock SA payments (card, Ozow EFT, Capitec Pay, SnapScan, 1Voucher)
- Promo codes (`BRAAM20` = 20% off Amapiano, `VULA50` = R50 off)
- Referral wallet (R20 when a friend buys with your code)
- Official resale with 110% face-value cap and QR revocation
- Wallet pass JSON + calendar invite (Apple Wallet certs are not in this slice)
- WhatsApp + email confirmation logs
- Rotating HMAC QR tickets
- Offline-capable web scanner with duplicate detection
- Live gate heat map (scans by door + 15-minute flow)
- Split group payments, waitlist, refunds, 24h payout ledger
- Organiser dashboard and admin organiser approval

## Stack

| Piece | Why |
| --- | --- |
| Next.js (TypeScript) | Buyer + organiser web, SEO event pages, PWA scanner |
| Spring Boot 4 / Java 21 | Users, events, orders, money, refunds, payouts, growth |
| Go | Gate scans, QR crypto, offline cache |
| PostgreSQL 16 | Tickets and money |
| Redis | Hold timers + scan de-dupe |

Native iOS/Android, Kafka, NFC, services marketplace, Stokvels, and AI are **not** in this slice.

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
| 0822222222 | Buyer Thabo (ticket `VLATHABO1`, referral credit R20) |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · PIN `123456` · listed resale ticket |

Thabo’s referral code is `THABO2222`. Try checkout with `BRAAM20`.

## Fees

3% + R2 per ticket, shown before pay. Organisers can absorb the fee. Payouts sit in a rolling 24-hour queue. Resale asks cannot exceed 10% above face.

## What’s next (do not build yet)

Live PayFast/Ozow/Twilio keys, Apple/Google Wallet certificates, NFC wristbands, services marketplace, then Nigeria/Kenya rails.
