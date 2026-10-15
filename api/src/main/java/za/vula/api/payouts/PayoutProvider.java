package za.vula.api.payouts;

import java.util.List;

/**
 * Provider-ready payout boundary. A real implementation (Paystack Transfers, Peach Payouts, bank H2H) plugs in here.
 * Until one is wired and VULA_PAYOUTS_LIVE=true, Azantix moves no money: batches are exported for the bank instead.
 */
public interface PayoutProvider {
	String name();

	boolean live();

	/** Returns the provider's batch reference. */
	String submit(String batchReference, List<PayoutLine> lines);

	record PayoutLine(String payoutId, String organiser, String accountHolder, String bank, String branchCode,
			String accountNumber, String accountType, java.math.BigDecimal amount, String reference) {
	}

	/** Default: nothing is live, so nothing can be submitted. */
	final class Disabled implements PayoutProvider {
		@Override
		public String name() {
			return "manual_export";
		}

		@Override
		public boolean live() {
			return false;
		}

		@Override
		public String submit(String batchReference, List<PayoutLine> lines) {
			throw new IllegalStateException("No payout provider is switched on");
		}
	}
}
