import { test } from "node:test";
import assert from "node:assert/strict";
import { detectWallets, walletIds, withWallets } from "../src/lib/wallet-pay";
import { safePixels } from "../src/lib/pixels";

test("wallets show only where the device supports them, first in the list", () => {
  assert.deepEqual(walletIds({ applePay: true, googlePay: false }), ["applepay"]);
  assert.deepEqual(walletIds({ applePay: true, googlePay: true }, "NG"), []);
  assert.deepEqual(withWallets(["capitec", "card"], ["googlepay"]), ["googlepay", "capitec", "card"]);
  assert.deepEqual(detectWallets({ ApplePaySession: { canMakePayments: () => true } }, "iPhone"), { applePay: true, googlePay: false });
  assert.deepEqual(detectWallets({ PaymentRequest: {} }, "Mozilla Android Chrome"), { applePay: false, googlePay: true });
  assert.deepEqual(detectWallets({}, "Firefox"), { applePay: false, googlePay: false });
});

test("pixels load only with consent and only with clean IDs", () => {
  const p = { metaPixelId: "123456789012", googleTagId: "G-ABC1234" };
  assert.deepEqual(safePixels(p, null), { meta: null, google: null });
  assert.deepEqual(safePixels(p, "no"), { meta: null, google: null });
  assert.deepEqual(safePixels(p, "yes"), { meta: "123456789012", google: "G-ABC1234" });
  assert.deepEqual(safePixels({ metaPixelId: "1');alert(1)//", googleTagId: "x" }, "yes"), { meta: null, google: null });
});
