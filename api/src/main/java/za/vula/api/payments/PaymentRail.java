package za.vula.api.payments;

public enum PaymentRail {
	PEACH, PAYSTACK, MPESA, OZOW, CASH, BNPL, PAYFAST, SNAPSCAN, CAPITEC, CYBERFORGE;

	public static PaymentRail of(String method, String currency) {
		String m = method == null ? "" : method.toLowerCase();
		String c = currency == null ? "ZAR" : currency.toUpperCase();
		if ("paystack".equals(m) || "NGN".equals(c)) {
			return PAYSTACK;
		}
		if ("mpesa".equals(m) || "KES".equals(c)) {
			return MPESA;
		}
		if ("cash".equals(m)) {
			return CASH;
		}
		if ("payfast".equals(m)) {
			return PAYFAST;
		}
		// Direct merchant rails when their keys are set; otherwise these brands stay on Peach.
		if ("snapscan".equals(m) && SnapScanPay.configured()) {
			return SNAPSCAN;
		}
		if ("capitec".equals(m) && CapitecPayDirect.configured()) {
			return CAPITEC;
		}
		if ("bnpl".equals(m)) {
			return BNPL;
		}
		// Instant EFT goes through Ozow when Ozow keys are set, otherwise Peach EFTsecure.
		if ("ozow".equals(m) || ("eft".equals(m) && OzowPay.configured())) {
			return OZOW;
		}
		// Cyberforge Pay only when it is the chosen primary provider and it is configured; otherwise Peach as before.
		if (CyberforgePay.primary() && CyberforgePay.fromEnv().configured()) {
			return CYBERFORGE;
		}
		return PEACH;
	}
}
