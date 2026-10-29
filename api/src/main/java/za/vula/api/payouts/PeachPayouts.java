package za.vula.api.payouts;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Peach Payments Payouts. The endpoint comes from PEACH_PAYOUTS_URL because Peach issues it per merchant during onboarding;
 * the payload follows their single-payout API and must be checked against the merchant's sandbox before going live.
 */
final class PeachPayouts implements TransferProvider {
	private static final ObjectMapper JSON = new ObjectMapper();
	private final String token;
	private final String url;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	PeachPayouts(String token, String url) {
		this.token = token;
		this.url = url == null || url.isBlank() ? "https://api.peachpayments.com/payouts" : url;
	}

	@Override
	public String name() {
		return "peach_payouts";
	}

	@Override
	public boolean live() {
		return true;
	}

	@Override
	public Result send(Transfer t) {
		try {
			String body = JSON.writeValueAsString(Map.of("merchantTransactionId", t.idempotencyKey(), "amount", t.amount().toPlainString(),
					"currency", "ZAR", "beneficiary", Map.of("name", t.accountHolder(), "accountNumber", t.accountNumber(), "branchCode", t.bankCode()),
					"reference", t.reference()));
			HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("Authorization", "Bearer " + token)
					.header("Content-Type", "application/json").header("Idempotency-Key", t.idempotencyKey())
					.POST(HttpRequest.BodyPublishers.ofString(body)).build();
			HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
			if (res.statusCode() >= 300) throw new IllegalStateException("Peach payout failed with HTTP " + res.statusCode());
			JsonNode n = JSON.readTree(res.body());
			return new Result(n.path("id").asText(t.idempotencyKey()), n.path("status").asText("pending"));
		} catch (java.io.IOException | InterruptedException e) {
			throw new IllegalStateException("Peach payouts unreachable", e);
		}
	}
}
