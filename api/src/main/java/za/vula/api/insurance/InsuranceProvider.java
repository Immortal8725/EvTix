package za.vula.api.insurance;

import java.math.BigDecimal;

/** A ticket-insurance underwriter. A real provider is plugged in later once keys and a contract exist. */
public interface InsuranceProvider {
	String name();

	Quote quote(BigDecimal orderTotal);

	/** Bind cover for a paid order; returns the provider's policy reference. */
	String bind(String orderRef, BigDecimal premium, BigDecimal cover);

	/** Ask the provider to decide a claim. */
	Decision claim(String policyRef, String reason, String detail);

	record Quote(BigDecimal premium, BigDecimal cover) {}

	record Decision(boolean approved, String message) {}
}
