# Cyberforge Pay provider for Azantix

Azantix can send rand checkouts through Cyberforge Pay (`Immortal8725/CYBERFORGE-pay`), which uses Paystack underneath. Azantix is its first tenant.

This is built against Cyberforge Pay draft PR #3, branch `test/sandbox-ci`. That branch is Paystack-only and is not deployed yet.

By default nothing changes: Peach stays the provider for rand checkouts until `PAYMENTS_PRIMARY_PROVIDER=cyberforge` is set.

## The Cyberforge Pay contract used

Tenant authentication is an OAuth2 bearer JWT. The token carries a `tenant_id` claim, and the issuer is set by `JWT_ISSUER` on Cyberforge Pay, with audience `cyberforge-pay`.

| Call | Scope | What Azantix sends | What comes back |
| --- | --- | --- | --- |
| `POST /v1/payments` | `payments.write` | Header `Idempotency-Key`, body `{externalRef, amount, currency: "ZAR", email}` | `{action: checkout URL, formFields: {}}`. There is no payment id in the response. |
| `GET /v1/payments/by-key/{key}` | `payments.read` | The idempotency key, which must be a UUID | `{id, externalRef, status, amount, currency}` |
| `GET /v1/payments/{id}` | `payments.read` | The Cyberforge Pay payment id | Same status body |
| `POST /v1/payments/{id}/refunds` | `refunds.write` | Header `Idempotency-Key`, body `{amount?, reason?}` | `{id, paymentId, amount, status, ...}` |

- **Duplicate orders:** a second `POST /v1/payments` with the same `externalRef` while the payment is PENDING returns the existing checkout. If that payment is already paid, Cyberforge Pay answers 409.
- **Statuses:** PENDING, PAID, CANCELLED, PARTIALLY_REFUNDED and REFUNDED. A failed Paystack attempt leaves the payment PENDING and opens a retry checkout.
- **Merchant notifications:** Cyberforge Pay receives Paystack webhooks at `/webhooks/paystack`. It does not send webhooks or callbacks to tenants. `/internal/deliveries` is for billing emails and SMS, not payment notifications.

## How Azantix uses it

1. When `PAYMENTS_PRIMARY_PROVIDER=cyberforge` and Cyberforge Pay is configured, rand checkouts that would have gone to Peach go to Cyberforge Pay. Cash, pay later, SnapScan, Capitec, Ozow EFT, PayFast and NGN Paystack keep their current routing.
2. Azantix calls `POST /v1/payments` with `externalRef` and `Idempotency-Key` both set to the Azantix order id, then redirects the buyer to the `action` URL.
3. Cyberforge Pay does not set a Paystack `callback_url`, so the buyer may not come back automatically. When the buyer opens `/orders/{id}`, the web app calls `POST /api/v1/orders/{id}/cyberforge/verify`. A scheduled job also checks pending Cyberforge Pay payments every 60 seconds (`CYBERFORGE_PAY_POLL_MS`).
4. Verification calls `GET /v1/payments/by-key/{orderId}` server-side. The order is marked paid only when the status is PAID, the `externalRef` is this order, the currency is ZAR and the amount equals the order total.
5. `POST /api/v1/webhooks/cyberforge` refuses every request with 501, because there is no signed merchant callback to verify. A forged callback cannot pay an order.
6. Refunds for orders paid through Cyberforge Pay go to `POST /v1/payments/{id}/refunds` with idempotency key `azantix-refund-{orderId}`. If that fails, the refund is marked `manual`, as with PayFast.
7. If Cyberforge Pay is unreachable or returns an error when checkout starts, the buyer sees: "Online payment is temporarily unavailable. Your order is still held, so please try again in a few minutes." If `CYBERFORGE_PAY_FALLBACK=true`, Azantix tries Peach instead, and the response includes `fallbackFrom: cyberforge`.
8. Checkout funnel stages: PR #168, which adds the funnel tables, is not merged. The provider has TODO comments where the funnel hooks belong.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PAYMENTS_PRIMARY_PROVIDER` | `cyberforge` routes rand checkouts through Cyberforge Pay. Unset or any other value keeps the current behaviour. |
| `CYBERFORGE_PAY_BASE_URL` | Base URL of the Cyberforge Pay service. |
| `CYBERFORGE_PAY_TENANT_ID` | The Azantix tenant id. It is recorded for reference; the tenant is taken from the token's `tenant_id` claim. |
| `CYBERFORGE_PAY_API_KEY` | The tenant bearer JWT. Cyberforge Pay has no static API key, so this holds a token issued by its identity provider with `payments.write`, `payments.read` and `refunds.write`. |
| `CYBERFORGE_PAY_FALLBACK` | `true` falls back to Peach if Cyberforge Pay cannot start checkout. Default off. |
| `CYBERFORGE_PAY_POLL_MS` | How often pending Cyberforge Pay payments are checked. Default 60000. |
| `CYBERFORGE_PAY_WEBHOOK_SECRET` | Not used. Cyberforge Pay has no tenant webhooks to sign. |

## Setup steps

1. Deploy Cyberforge Pay from `test/sandbox-ci` to staging, with Paystack test keys and the Paystack test webhook pointed at `https://<cyberforge host>/webhooks/paystack`.
2. Create the Azantix tenant in Cyberforge Pay and note its tenant id.
3. Issue a tenant token for Azantix from the identity provider configured as `JWT_ISSUER`, with audience `cyberforge-pay`, the Azantix `tenant_id`, and scopes `payments.write`, `payments.read` and `refunds.write`. There is no endpoint in Cyberforge Pay that issues tenant API keys.
4. On the Azantix Render API, set `CYBERFORGE_PAY_BASE_URL`, `CYBERFORGE_PAY_TENANT_ID` and `CYBERFORGE_PAY_API_KEY`. Leave `PAYMENTS_PRIMARY_PROVIDER` unset until you are ready.
5. Set `PAYMENTS_PRIMARY_PROVIDER=cyberforge` on staging and redeploy.
6. Buy a ticket and pay on the Paystack checkout with Paystack test cards, for example `4084084084084081`. Check that the order becomes paid after returning to the order page, or within a minute through the poll.
7. Try a declined test card and confirm the order is not marked paid.
8. Refund a paid test order and check the refund in Cyberforge Pay.

## Gaps in Cyberforge Pay

- There are no merchant webhooks or callbacks to tenants. Azantix relies on the return visit and polling.
- There are no tenant API keys. Tenants must present a JWT from an external issuer, and tokens expire, so Azantix needs a way to refresh them.
- The initiate response has no payment id, so Azantix looks payments up by idempotency key. That only works because the key is the order UUID.
- There is no lookup by `externalRef`.
- There is no way for a tenant to set a return URL. Paystack's `callback_url` is not set.
- Status lookup reads Cyberforge Pay's database. It does not ask Paystack, so payment confirmation depends on the Paystack webhook reaching Cyberforge Pay, or on its daily refresh job.
- A declined attempt is not reported as a failed payment status.
