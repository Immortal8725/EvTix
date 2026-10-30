package za.vula.api.payouts;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Money out to one organiser bank account (same-day and instant payouts). Paystack Transfers or Peach Payouts plug in
 * here. In test mode, or when no provider keys are set, the mock records the transfer and moves no money.
 */
public interface TransferProvider {
	String name();

	/** True only when keys are set AND VULA_PAYOUTS_LIVE=true. */
	boolean live();

	Result send(Transfer t);

	record Transfer(String idempotencyKey, String accountHolder, String bankCode, String accountNumber, BigDecimal amount,
			String reference) {
	}

	record Result(String providerReference, String status) {
	}

	static TransferProvider fromEnv() {
		boolean live = "true".equalsIgnoreCase(System.getenv("VULA_PAYOUTS_LIVE"));
		String paystack = System.getenv("PAYSTACK_SECRET_KEY");
		String peach = System.getenv("PEACH_PAYOUTS_TOKEN");
		if (live && paystack != null && !paystack.isBlank()) return new PaystackTransfers(paystack);
		if (live && peach != null && !peach.isBlank()) return new PeachPayouts(peach, System.getenv("PEACH_PAYOUTS_URL"));
		return new Mock();
	}

	/** Records transfers in memory. Never moves money; idempotent on the key. */
	final class Mock implements TransferProvider {
		private final Map<String, Result> sent = new ConcurrentHashMap<>();

		@Override
		public String name() {
			return "mock";
		}

		@Override
		public boolean live() {
			return false;
		}

		@Override
		public Result send(Transfer t) {
			return sent.computeIfAbsent(t.idempotencyKey(), k -> new Result("MOCK-" + UUID.randomUUID().toString().substring(0, 8), "success"));
		}

		public int count() {
			return sent.size();
		}
	}
}
