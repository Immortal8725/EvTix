// Apple Pay and Google Pay go through Peach as card brands. Only offer them on a device that can use them.
export type WalletSupport = { applePay: boolean; googlePay: boolean };

export const WALLET_METHODS = [
  { id: "applepay", label: "Apple Pay", note: "Pay with Face ID or Touch ID · Peach" },
  { id: "googlepay", label: "Google Pay", note: "Pay with a card saved in Google · Peach" },
];

export function walletIds(s: WalletSupport, country = "ZA"): string[] {
  if (country !== "ZA") return [];
  const out: string[] = [];
  if (s.applePay) out.push("applepay");
  if (s.googlePay) out.push("googlepay");
  return out;
}

/** Wallets go first: one tap beats typing a card on a phone. Card stays in the list as the fallback. */
export function withWallets(rails: string[], wallets: string[]): string[] {
  return [...wallets.filter((w) => !rails.includes(w)), ...rails];
}

export function detectWallets(w: unknown, ua: string): WalletSupport {
  const win = w as { ApplePaySession?: { canMakePayments?: () => boolean }; PaymentRequest?: unknown };
  let applePay = false;
  try {
    applePay = !!win.ApplePaySession?.canMakePayments?.();
  } catch {
    applePay = false;
  }
  const googlePay = !applePay && !!win.PaymentRequest && /Android|Chrome/i.test(ua) && !/iPhone|iPad/i.test(ua);
  return { applePay, googlePay };
}
