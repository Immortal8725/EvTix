# Cyberforge Pay provider for Azantix

Azantix can send rand checkouts through Cyberforge Pay (`Immortal8725/CYBERFORGE-pay`), which uses Paystack underneath. Azantix is its first tenant.

This is built against Cyberforge Pay draft PR #3, branch `test/sandbox-ci`, which is Paystack-only and is not deployed yet.

By default nothing changes: Peach stays the provider for rand checkouts until `PAYMENTS_PRIMARY_PROVIDER=cyberforge` is set.

## The Cyberforge Pay contract used

Tenant authentication is a long-lived tenant API key (`cfp_test_...` or `cfp_live_...`) sent as `Authorization: Bearer <api key>`. Cyberforge Pay resolves the tenant from the key.

| Call | Scope | What Azantix sends | What comes back |
| --- | --- | --- | --- |
| `POST /v1/payments` | `payments.write` | Header `Idempotency-Key`, body `{externalRef, amount, currency: "ZAR", email, returnUrl}` | `{action: checkout URL, formFields: {}, paymentId, status, reference}` |
| `GET /v1/payments/{paymentId}` | `payments.read` | The stored Cyberforge Pay payment id | `{id, externalRef, status, amount, currency}` |
| `GET /v1/payments?externalRef=...` | `payments.read` | The Azantix order id | Same status body |
| `POST /v1/payments/{paymentId}/refunds` | `refunds.write` | Header `Idempotency-Key`, body `{amount?, reason?}` | `{id, paymentId, amount, status, ...}` |

- **Duplicate orders:** a second `POST /v1/payments` with the same `externalRef` while the payment is PENDING or FAILED returns the existing payment. If that payment is already paid, Cyberforge Pay answers 409.
- **Statuses:** PENDING, PAID, FAILED, CANCELLED, PARTIALLY_REFUNDED and REFUNDED. A declined or abandoned charge makes the payment FAILED; a later successful attempt is still credited by Cyberforge Pay.
- **Live status:** a status lookup for a PENDING or FAILED payment older than about 30 seconds makes Cyberforge Pay check Paystack before answering.
- **Return URL:** `returnUrl` must be on the tenant's allowed origins in Cyberforge Pay (`PUT /v1/allowed-origins`). It is passed to Paystack as the callback URL, so the buyer returns to the Azantix order page.
- **Merchant webhooks:** Cyberforge Pay posts `payment.succeeded`, `payment.failed`, `refund.succeeded` and `refund.failed` to the tenant endpoint registered with `PUT /v1/webhook-endpoint`. Headers: `CFP-Event-Id` and `CFP-Signature: t=<unix seconds>,v1=<hex>`, where `v1` is HMAC-SHA256 of `<t>.<raw body>` keyed with the signing secret. Failed deliveries are retried up to 8 times over about 24 hours.

## How Azantix uses it

1. When `PAYMENTS_PRIMARY_PROVIDER=cyberforge` and Cyberforge Pay is configured, rand checkouts that would have gone to Peach go to Cyberforge Pay. Cash, pay later, SnapScan, Capitec, Ozow EFT, PayFast and NGN Paystack keep their current routing.
2. Azantix calls `POST /v1/payments` with `externalRef` and `Idempotency-Key` set to the Azantix order id and `returnUrl` set to `<PUBLIC_WEB_URL>/orders/<orderId>`. It stores the returned `paymentId` as the payment's provider reference and redirects the buyer to the `action` URL.
3. When the buyer opens `/orders/{id}`, the web app calls `POST /api/v1/orders/{id}/cyberforge/verify`.
4. Verification looks the payment up by the stored `paymentId`, or by `externalRef` for payments started before payment ids were stored. The order is marked paid only when the status is PAID, the `externalRef` is this order, the currency is ZAR and the amount equals the order total.
5. `POST /api/v1/webhooks/cyberforge` verifies the signature with `CYBERFORGE_PAY_WEBHOOK_SECRET`, rejects timestamps more than 5 minutes away, and processes each `CFP-Event-Id` once (table `cyberforge_webhook_events`, migration V87).
   - `payment.succeeded`: runs the same server-side verification as step 4 before marking the order paid.
   - `payment.failed`: confirms with Cyberforge Pay that the payment is FAILED and not paid, then marks the order failed and releases the hold.
   - `refund.succeeded`: marks the order's open refunds paid and the payment refunded. `refund.failed`: marks the open refunds failed.
   - If Cyberforge Pay cannot be reached while handling an event, Azantix answers 503 and forgets the event id, so the retry is processed.
6. Polling stays as a slower safety net: pending Cyberforge Pay payments are checked every 5 minutes (`CYBERFORGE_PAY_POLL_MS`, default 300000). If polling finds FAILED after the hold has expired, the order is marked failed.
7. Refunds for orders paid through Cyberforge Pay go to `POST /v1/payments/{paymentId}/refunds` with idempotency key `azantix-refund-{orderId}`. If that fails, the refund is marked `manual`, as with PayFast.
8. If Cyberforge Pay is unreachable or returns an error when checkout starts, the buyer sees: "Online payment is temporarily unavailable. Your order is still held, so please try again in a few minutes." If `CYBERFORGE_PAY_FALLBACK=true`, Azantix tries Peach instead, and the response includes `fallbackFrom: cyberforge`.
9. Checkout funnel stages: PR #168, which adds the funnel tables, is not merged. The provider has TODO comments where the funnel hooks belong.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PAYMENTS_PRIMARY_PROVIDER` | `cyberforge` routes rand checkouts through Cyberforge Pay. Unset or any other value keeps the current behaviour. |
| `CYBERFORGE_PAY_BASE_URL` | Base URL of the Cyberforge Pay service. |
| `CYBERFORGE_PAY_TENANT_ID` | The Azantix tenant id. It is recorded for reference; the tenant is taken from the API key. |
| `CYBERFORGE_PAY_API_KEY` | The Azantix tenant API key from Cyberforge Pay (`cfp_test_...` or `cfp_live_...`), with scopes `payments.write`, `payments.read` and `refunds.write`. |
| `CYBERFORGE_PAY_WEBHOOK_SECRET` | The signing secret returned once when the Azantix webhook endpoint is registered in Cyberforge Pay. |
| `PUBLIC_WEB_URL` | Azantix web base URL, used for the return URL `/orders/<orderId>`. Its origin must be allowed in Cyberforge Pay. |
| `CYBERFORGE_PAY_FALLBACK` | `true` falls back to Peach if Cyberforge Pay cannot start checkout. Default off. |
| `CYBERFORGE_PAY_POLL_MS` | How often pending Cyberforge Pay payments are checked. Default 300000 (5 minutes). |

## Setup steps

1. Deploy Cyberforge Pay from `test/sandbox-ci` to staging, with Paystack test keys and the Paystack test webhook pointed at `https://<cyberforge host>/webhooks/paystack`. Apply migrations through V7 and the runtime grants.
2. Create the Azantix tenant in Cyberforge Pay and note its tenant id.
3. With an admin or owner tenant JWT for Azantix, call `POST /v1/api-keys` with scopes `payments.write`, `payments.read` and `refunds.write`, and store the key it shows once.
4. With the same admin JWT, call `PUT /v1/allowed-origins` with the Azantix web origin, and `PUT /v1/webhook-endpoint` with `{"url": "https://<azantix api host>/api/v1/webhooks/cyberforge"}`. Store the signing secret it shows once.
5. On the Azantix Render API, set `CYBERFORGE_PAY_BASE_URL`, `CYBERFORGE_PAY_TENANT_ID`, `CYBERFORGE_PAY_API_KEY` and `CYBERFORGE_PAY_WEBHOOK_SECRET`. Leave `PAYMENTS_PRIMARY_PROVIDER` unset until you are ready.
6. Set `PAYMENTS_PRIMARY_PROVIDER=cyberforge` on staging and redeploy.
7. Buy a ticket and pay on the Paystack checkout with Paystack test cards, for example `4084084084084081`. Check that the buyer returns to the order page and the order becomes paid, through the webhook or the return visit.
8. Try a declined test card and confirm the order is not marked paid.
9. Refund a paid test order and check the refund in Cyberforge Pay.
