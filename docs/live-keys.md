# Live keys and certificates

Keep Spring + Go + Next. Fill `.env` from `.env.example`.

## Payments

| Rail | Currency | Methods | Webhook |
| --- | --- | --- | --- |
| Peach | ZAR | card, Capitec Pay, 1Voucher, EFT, SnapScan, PayJustNow | `POST /api/v1/webhooks/peach` header `X-Peach-Signature` = hex HMAC-SHA256(secret, raw body) |
| Paystack | NGN | card / transfer | `POST /api/v1/webhooks/paystack` header `x-paystack-signature` = hex HMAC-SHA512(secret, raw body) |
| M-Pesa Daraja | KES | STK Push | `POST /api/v1/webhooks/mpesa` optional `X-EvTix-Mpesa-Secret` |

Point each PSP dashboard at those URLs. Until secrets are set, checkout cannot mark an order paid. `/api/v1/payments/demo/complete` refuses.

## Apple Wallet

`secrets/apple/signerCert.pem`, `signerKey.pem`, `wwdr.pem`, plus a passkit `model/` directory. `wallet/` uses **passkit-generator**.

## Google Wallet

`secrets/google-wallet.json` service account. Issuer id in `GOOGLE_WALLET_ISSUER`.

## Kafka + ClickHouse

`docker compose up -d` (Redpanda :19092, ClickHouse HTTP :18123). Then:

```
export KAFKA_BOOTSTRAP=127.0.0.1:19092
export CLICKHOUSE_URL=http://127.0.0.1:18123
```

Spring emits `ticket.purchased` and `gate.scanned`. `live/` consumes Kafka (and Redis streams as the local bus) and pushes Nomsa’s dashboard over WebSocket `:18083`.
