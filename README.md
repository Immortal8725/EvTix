# Vula

South African (then Lagos, then Nairobi) event ticketing. Sell tickets, deliver them on WhatsApp, scan at the gate when the venue has no signal.

This repo is **Phases 1–4 of the product**, still on **one Spring Boot service + Go QR + Next.js**. Kafka, ClickHouse, Python AI, React Native, and a 20-service mesh are not here — the features are.

## What works

**Phase 1 — sell and scan**
- Phone OTP (`123456`), events, 10-minute holds, mock SA rails, WhatsApp logs, rotating HMAC QR, offline scanner, split pay, waitlist, refunds

**Phase 2 — growth**
- Promo codes, referrals, official resale (110% cap + QR kill), wallet pass JSON, 1Voucher, live gate heat map

**Phase 3 — differentiation**
- Services marketplace with escrow + milestones
- NFC wristband tap (simulate UID at the scanner)
- Rule-based demand pricing
- White-label venue pages (`/v/the-orbit`)
- `.ac.za` campus gate
- CPA sliding-scale refunds
- SAMRO/SAMPRA 4% on music/nightlife
- 80/20 rolling reserve (20% held until 48h after the show)
- Demo ticket factoring (R15k venue deposit)

**Phase 4 — scale (mocked rails)**
- ZA / NG / KE feed switcher
- Lagos (Paystack) and Nairobi (M-Pesa) demo events
- PayJustNow BNPL at checkout
- Stokvel ticket pools
- Uber/Bolt deep links, bar pre-order, memory box

## Run locally

Java 21, Go 1.22+, Node 22, PostgreSQL 16, Redis.

```bash
./scripts/dev.sh
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

| Port | Service |
| --- | --- |
| 43123 | Next.js |
| 18080 | Spring Boot |
| 18081 | Go scan |

## Demo accounts (OTP `123456`)

| Phone | Role |
| --- | --- |
| 0822222222 | Buyer Thabo — ticket, R20 referral credit, Wits `.ac.za` verified |
| 0821111111 | Organiser Nomsa Live |
| 0820000000 | Admin |
| 0823333333 | Gate staff · PIN `123456` |
| 0825555555 | Vendor Braam Sound Co-op |

Codes: `BRAAM20`, `VULA50`, referral `THABO2222`. NFC demo: `NFC-VLATHABO1` (or the UID on the ticket).

## Honest limits

Live PayFast / Ozow / Paystack / M-Pesa / Twilio / Apple Wallet certificates are **mocked**. Same webhook. Plug keys when you have them. No Kafka, no NFC hardware, no trained pricing model.
