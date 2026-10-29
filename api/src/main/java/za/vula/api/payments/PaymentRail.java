package za.vula.api.payments;

public enum PaymentRail {
	PEACH, PAYSTACK, MPESA, OZOW, CASH, BNPL;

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
		if ("bnpl".equals(m)) {
			return BNPL;
		}
		// Instant EFT goes through Ozow when Ozow keys are set, otherwise Peach EFTsecure.
		if ("ozow".equals(m) || ("eft".equals(m) && OzowPay.configured())) {
			return OZOW;
		}
		return PEACH;
	}
}
