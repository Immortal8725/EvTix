package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class WebhookPayloadTest {
	private final ObjectMapper mapper = new ObjectMapper();

	@Test
	void jsonIsKeptAndFormPostsAreWrapped() throws Exception {
		assertEquals("{\"a\":1}", PaymentGateway.jsonPayload(mapper, "{\"a\":1}"));
		String wrapped = PaymentGateway.jsonPayload(mapper, "id=abc&result.code=000.100.110");
		assertEquals("id=abc&result.code=000.100.110", mapper.readTree(wrapped).get("raw").asText());
		assertNull(PaymentGateway.jsonPayload(mapper, " "));
	}
}
