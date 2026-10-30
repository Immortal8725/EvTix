package za.vula.api.payouts;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/** Paystack Transfers: create a NUBAN/BASA transfer recipient, then a transfer. Needs a Paystack ZA business account with transfers on. */
final class PaystackTransfers implements TransferProvider {
	private static final ObjectMapper JSON = new ObjectMapper();
	private final String secret;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	PaystackTransfers(String secret) {
		this.secret = secret;
	}

	@Override
	public String name() {
		return "paystack_transfers";
	}

	@Override
	public boolean live() {
		return true;
	}

	@Override
	public Result send(Transfer t) {
		JsonNode rec = post("/transferrecipient", Map.of("type", "basa", "name", t.accountHolder(), "account_number", t.accountNumber(),
				"bank_code", t.bankCode(), "currency", "ZAR"));
		String code = rec.path("data").path("recipient_code").asText();
		long cents = t.amount().movePointRight(2).longValueExact();
		JsonNode tr = post("/transfer", Map.of("source", "balance", "amount", cents, "recipient", code, "reason", t.reference(),
				"reference", t.idempotencyKey()));
		return new Result(tr.path("data").path("transfer_code").asText(), tr.path("data").path("status").asText("pending"));
	}

	private JsonNode post(String path, Map<String, Object> body) {
		try {
			HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.paystack.co" + path)).timeout(Duration.ofSeconds(20))
					.header("Authorization", "Bearer " + secret).header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build();
			HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
			JsonNode n = JSON.readTree(res.body());
			if (res.statusCode() >= 300 || !n.path("status").asBoolean()) {
				throw new IllegalStateException("Paystack " + path + " failed: " + n.path("message").asText());
			}
			return n;
		} catch (java.io.IOException | InterruptedException e) {
			throw new IllegalStateException("Paystack " + path + " unreachable", e);
		}
	}
}
