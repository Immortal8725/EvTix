package za.vula.api.payments;

public enum PaymentRail {
	PEACH, PAYSTACK, MPESA;

	public static PaymentRail of(String method, String currency) {
		String m = method == null ? "" : method.toLowerCase();
		String c = currency == null ? "ZAR" : currency.toUpperCase();
		if ("paystack".equals(m) || "NGN".equals(c)) {
			return PAYSTACK;
		}
		if ("mpesa".equals(m) || "KES".equals(c)) {
			return MPESA;
		}
		return PEACH;
	}
}
