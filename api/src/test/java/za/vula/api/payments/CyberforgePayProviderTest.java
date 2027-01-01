package za.vula.api.payments;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import com.github.tomakehurst.wiremock.client.WireMock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Order;
import za.vula.api.domain.User;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.JwtService;

/**
 * Cyberforge Pay provider against a WireMock stub of the Cyberforge Pay contract (test/sandbox-ci).
 * Needs VULA_TEST_DB_URL pointing at a throwaway Postgres (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class CyberforgePayProviderTest {
	static WireMockServer cf;

	@Autowired PaymentGateway gateway;
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired OrderRepo orders;
	@Autowired UserRepo users;
	@Autowired MockMvc mvc;
	@Autowired JwtService jwt;

	@BeforeAll
	static void startStub() {
		cf = new WireMockServer(WireMockConfiguration.options().dynamicPort());
		cf.start();
	}

	@AfterAll
	static void stopStub() {
		cf.stop();
		for (String k : new String[] {"PAYMENTS_PRIMARY_PROVIDER", "CYBERFORGE_PAY_BASE_URL", "CYBERFORGE_PAY_API_KEY",
				"CYBERFORGE_PAY_TENANT_ID", "CYBERFORGE_PAY_FALLBACK", "CYBERFORGE_PAY_WEBHOOK_SECRET"}) {
			System.clearProperty(k);
		}
	}

	@BeforeEach
	void configure() {
		cf.resetAll();
		System.setProperty("PAYMENTS_PRIMARY_PROVIDER", "cyberforge");
		System.setProperty("CYBERFORGE_PAY_BASE_URL", cf.baseUrl());
		System.setProperty("CYBERFORGE_PAY_API_KEY", "test-tenant-token");
		System.setProperty("CYBERFORGE_PAY_TENANT_ID", UUID.randomUUID().toString());
		System.clearProperty("CYBERFORGE_PAY_FALLBACK");
		System.setProperty("CYBERFORGE_PAY_WEBHOOK_SECRET", SECRET);
	}

	static final String SECRET = "whsec_test_fixture";
	final Map<UUID, String> paymentIds = new java.util.HashMap<>();

	String paymentId(UUID order) {
		return paymentIds.computeIfAbsent(order, o -> UUID.randomUUID().toString());
	}

	@AfterEach
	void reset() {
		System.clearProperty("PAYMENTS_PRIMARY_PROVIDER");
	}

	UUID newUser(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, email, first_name, role) VALUES (:id, :p, :e, 'Buyer', :r)",
				new MapSqlParameterSource("id", id).addValue("p", "07" + digits.substring(0, 8))
						.addValue("e", "buyer-" + id.toString().substring(0, 8) + "@example.test").addValue("r", role));
		return id;
	}

	UUID newEvent() {
		UUID owner = newUser("organizer");
		UUID org = UUID.randomUUID();
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email, status)
				VALUES (:id, :u, 'CF Org', 'individual', 'Bank', '1234', 'Organiser', 'org@example.com', 'approved')
				""", new MapSqlParameterSource("id", org).addValue("u", owner));
		UUID event = UUID.randomUUID();
		db.update("""
				INSERT INTO events (id, organizer_id, title, slug, description, category, start_date_time, end_date_time,
				                    venue_name, venue_address, city, status, total_capacity)
				VALUES (:id, :o, 'CF Night', :s, 'Desc', 'music', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days',
				        'Venue', 'Address', 'Pretoria', 'published', 100)
				""", new MapSqlParameterSource("id", event).addValue("o", org).addValue("s", "cf-" + event.toString().substring(0, 8)));
		return event;
	}

	record Fixture(UUID buyer, UUID order) {
	}

	Fixture newOrder() {
		UUID buyer = newUser("buyer");
		UUID id = UUID.randomUUID();
		db.update("""
				INSERT INTO orders (id, user_id, event_id, status, subtotal, platform_fee, total, hold_expires_at)
				VALUES (:id, :u, :e, 'held', 200, 20, 220, NOW() + INTERVAL '10 minutes')
				""", new MapSqlParameterSource("id", id).addValue("u", buyer).addValue("e", newEvent()));
		return new Fixture(buyer, id);
	}

	void stubInitiate() {
		cf.stubFor(WireMock.post(urlEqualTo("/v1/payments")).willReturn(aResponse().withStatus(200)
				.withHeader("Content-Type", "application/json")
				.withBody("{\"action\":\"https://checkout.paystack.com/abc123\",\"formFields\":{},\"status\":\"PENDING\",\"reference\":\"ref-1\"}")));
	}

	/** The stub answers POST /v1/payments with a payment id derived per order, recorded when checkout starts. */
	void stubInitiateFor(UUID order) {
		cf.stubFor(WireMock.post(urlEqualTo("/v1/payments"))
				.withRequestBody(matchingJsonPath("$.externalRef", equalTo(order.toString())))
				.atPriority(5)
				.willReturn(okJson("{\"action\":\"https://checkout.paystack.com/abc123\",\"formFields\":{},\"paymentId\":\""
						+ paymentId(order) + "\",\"status\":\"PENDING\",\"reference\":\"ref-1\"}")));
	}

	void stubStatus(UUID order, String status, String amount) {
		String body = "{\"id\":\"" + paymentId(order) + "\",\"externalRef\":\"" + order + "\",\"status\":\"" + status
				+ "\",\"amount\":" + amount + ",\"currency\":\"ZAR\"}";
		cf.stubFor(get(urlEqualTo("/v1/payments/" + paymentId(order))).willReturn(okJson(body)));
		cf.stubFor(get(urlPathEqualTo("/v1/payments")).withQueryParam("externalRef", equalTo(order.toString())).willReturn(okJson(body)));
	}

	String storedRef(UUID order) {
		return db.queryForObject("SELECT provider_ref FROM payments WHERE order_id = :o ORDER BY created_at DESC LIMIT 1",
				Map.of("o", order), String.class);
	}

	String orderStatus(UUID order) {
		return db.queryForObject("SELECT status FROM orders WHERE id = :o", Map.of("o", order), String.class);
	}

	String provider(UUID order) {
		return db.queryForObject("SELECT provider FROM payments WHERE order_id = :o ORDER BY created_at DESC LIMIT 1",
				Map.of("o", order), String.class);
	}

	Map<String, Object> pay(Fixture f) {
		stubInitiateFor(f.order());
		User buyer = users.findById(f.buyer()).orElseThrow();
		Order order = orders.findById(f.order()).orElseThrow();
		return gateway.initiate(buyer, order, "card");
	}

	@Test
	void defaultRoutingIsUnchangedWhenTheFlagIsNotSet() {
		System.clearProperty("PAYMENTS_PRIMARY_PROVIDER");
		assertEquals(PaymentRail.PEACH, PaymentRail.of("card", "ZAR"));
		assertEquals(PaymentRail.PAYSTACK, PaymentRail.of("card", "NGN"));
		System.setProperty("PAYMENTS_PRIMARY_PROVIDER", "cyberforge");
		assertEquals(PaymentRail.CYBERFORGE, PaymentRail.of("card", "ZAR"));
		assertEquals(PaymentRail.CASH, PaymentRail.of("cash", "ZAR"));
		assertEquals(PaymentRail.PAYSTACK, PaymentRail.of("card", "NGN"));
	}

	@Test
	void initiationSendsApiKeyOrderRefReturnUrlAndStoresPaymentId() {
		stubInitiate();
		Fixture f = newOrder();
		Map<String, Object> out = pay(f);
		assertEquals("https://checkout.paystack.com/abc123", out.get("checkoutUrl"));
		assertEquals("cyberforge", out.get("provider"));
		assertEquals("cyberforge", provider(f.order()));
		assertEquals(paymentId(f.order()), storedRef(f.order()), "the Cyberforge Pay payment id is stored");
		cf.verify(WireMock.postRequestedFor(urlEqualTo("/v1/payments"))
				.withHeader("Authorization", equalTo("Bearer test-tenant-token"))
				.withRequestBody(matchingJsonPath("$.returnUrl", matching(".*/orders/" + f.order())))
				.withHeader("Idempotency-Key", equalTo(f.order().toString()))
				.withRequestBody(matchingJsonPath("$.externalRef", equalTo(f.order().toString())))
				.withRequestBody(matchingJsonPath("$.currency", equalTo("ZAR")))
				.withRequestBody(matchingJsonPath("$.email")));
	}

	@Test
	void payingTheSameOrderTwiceKeepsTheSameCyberforgePayment() {
		stubInitiate();
		Fixture f = newOrder();
		Map<String, Object> first = pay(f);
		Map<String, Object> second = pay(f);
		assertEquals(first.get("checkoutUrl"), second.get("checkoutUrl"));
		cf.verify(2, WireMock.postRequestedFor(urlEqualTo("/v1/payments"))
				.withHeader("Idempotency-Key", equalTo(f.order().toString()))
				.withRequestBody(matchingJsonPath("$.externalRef", equalTo(f.order().toString()))));
	}

	@Test
	void successfulVerificationMarksTheOrderPaidOnlyAfterCyberforgeConfirms() {
		stubInitiate();
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PENDING", "220.00");
		gateway.verifyCyberforge(f.order());
		assertNotEquals("paid", orderStatus(f.order()));

		stubStatus(f.order(), "PAID", "220.00");
		Map<String, Object> res = gateway.verifyCyberforge(f.order());
		assertEquals("paid", res.get("status"));
		assertEquals("paid", orderStatus(f.order()));
		gateway.verifyCyberforge(f.order());
		assertEquals("paid", orderStatus(f.order()), "verifying again is harmless");
	}

	@Test
	void paidWithADifferentAmountIsNotAccepted() {
		stubInitiate();
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "1.00");
		gateway.verifyCyberforge(f.order());
		assertNotEquals("paid", orderStatus(f.order()));
	}

	@Test
	void pendingOrFailedStatusNeverMarksTheOrderPaid() {
		stubInitiate();
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "FAILED", "220.00");
		gateway.verifyCyberforge(f.order());
		assertNotEquals("paid", orderStatus(f.order()));
		cf.stubFor(get(urlEqualTo("/v1/payments/by-key/" + f.order())).willReturn(aResponse().withStatus(503)));
		gateway.verifyCyberforge(f.order());
		assertNotEquals("paid", orderStatus(f.order()));
	}

	static String sign(String secret, long t, String body) throws Exception {
		javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
		mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"));
		return java.util.HexFormat.of().formatHex(mac.doFinal((t + "." + body).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
	}

	org.springframework.test.web.servlet.ResultActions webhook(String eventId, String body, String secret, long t) throws Exception {
		return mvc.perform(post("/api/v1/webhooks/cyberforge").contentType("application/json")
				.header("CFP-Event-Id", eventId)
				.header("CFP-Signature", "t=" + t + ",v1=" + sign(secret, t, body))
				.content(body));
	}

	String event(String id, String type, UUID order, String paymentId, String status) {
		return "{\"id\":\"" + id + "\",\"type\":\"" + type + "\",\"data\":{\"paymentId\":\"" + paymentId + "\",\"externalRef\":\"" + order
				+ "\",\"status\":\"" + status + "\",\"amount\":\"220.00\",\"currency\":\"ZAR\"}}";
	}

	long processed(String eventId) {
		return db.queryForObject("SELECT count(*) FROM cyberforge_webhook_events WHERE event_id = :id", Map.of("id", eventId), Long.class);
	}

	@Test
	void forgedOrStaleWebhookIsRejectedAndCannotPayAnOrder() throws Exception {
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "220.00");
		String id = UUID.randomUUID().toString();
		String body = event(id, "payment.succeeded", f.order(), paymentId(f.order()), "PAID");
		long now = java.time.Instant.now().getEpochSecond();
		webhook(id, body, "whsec_wrong", now).andExpect(status().isUnauthorized());
		webhook(id, body, SECRET, now - 600).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/v1/webhooks/cyberforge").contentType("application/json").content(body)).andExpect(status().isUnauthorized());
		assertNotEquals("paid", orderStatus(f.order()));
		assertEquals(0, processed(id));
	}

	@Test
	void signedPaymentSucceededWebhookVerifiesWithCyberforgeAndPaysOnce() throws Exception {
		Fixture f = newOrder();
		pay(f);
		String id = UUID.randomUUID().toString();
		String body = event(id, "payment.succeeded", f.order(), paymentId(f.order()), "PAID");
		long now = java.time.Instant.now().getEpochSecond();
		// The event says paid, but Cyberforge Pay still reports PENDING: the order is not paid.
		stubStatus(f.order(), "PENDING", "220.00");
		webhook(id, body, SECRET, now).andExpect(status().isOk());
		assertNotEquals("paid", orderStatus(f.order()));

		String id2 = UUID.randomUUID().toString();
		stubStatus(f.order(), "PAID", "220.00");
		webhook(id2, event(id2, "payment.succeeded", f.order(), paymentId(f.order()), "PAID"), SECRET, now).andExpect(status().isOk());
		assertEquals("paid", orderStatus(f.order()));
		cf.verify(getRequestedFor(urlEqualTo("/v1/payments/" + paymentId(f.order()))));

		// A retried delivery of the same event id is acknowledged as a duplicate and changes nothing.
		mvc.perform(post("/api/v1/webhooks/cyberforge").contentType("application/json")
				.header("CFP-Event-Id", id2)
				.header("CFP-Signature", "t=" + now + ",v1=" + sign(SECRET, now, event(id2, "payment.succeeded", f.order(), paymentId(f.order()), "PAID")))
				.content(event(id2, "payment.succeeded", f.order(), paymentId(f.order()), "PAID")))
				.andExpect(status().isOk())
				.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.duplicate").value(true));
		assertEquals("paid", orderStatus(f.order()));
	}

	@Test
	void signedPaymentSucceededWithADifferentAmountDoesNotPay() throws Exception {
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "1.00");
		String id = UUID.randomUUID().toString();
		webhook(id, event(id, "payment.succeeded", f.order(), paymentId(f.order()), "PAID"), SECRET, java.time.Instant.now().getEpochSecond())
				.andExpect(status().isOk());
		assertNotEquals("paid", orderStatus(f.order()));
	}

	@Test
	void paymentFailedWebhookMarksTheOrderFailedAndReleasesTheHold() throws Exception {
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "FAILED", "220.00");
		String id = UUID.randomUUID().toString();
		webhook(id, event(id, "payment.failed", f.order(), paymentId(f.order()), "FAILED"), SECRET, java.time.Instant.now().getEpochSecond())
				.andExpect(status().isOk());
		assertEquals("failed", orderStatus(f.order()));
		assertEquals("failed", db.queryForObject("SELECT status FROM payments WHERE order_id = :o", Map.of("o", f.order()), String.class));

		// A failure event is not acted on when Cyberforge Pay reports the payment as paid (late success).
		Fixture g = newOrder();
		pay(g);
		stubStatus(g.order(), "PAID", "220.00");
		String id2 = UUID.randomUUID().toString();
		webhook(id2, event(id2, "payment.failed", g.order(), paymentId(g.order()), "FAILED"), SECRET, java.time.Instant.now().getEpochSecond())
				.andExpect(status().isOk());
		assertEquals("paid", orderStatus(g.order()));
	}

	@Test
	void refundWebhooksUpdateTheRefund() throws Exception {
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "220.00");
		gateway.verifyCyberforge(f.order());
		UUID refund = UUID.randomUUID();
		db.update("INSERT INTO refunds (id, order_id, status, amount) VALUES (:id, :o, 'approved', 100)",
				new MapSqlParameterSource("id", refund).addValue("o", f.order()));
		String id = UUID.randomUUID().toString();
		webhook(id, event(id, "refund.succeeded", f.order(), paymentId(f.order()), "PROCESSED"), SECRET, java.time.Instant.now().getEpochSecond())
				.andExpect(status().isOk());
		assertEquals("paid", db.queryForObject("SELECT status FROM refunds WHERE id = :id", Map.of("id", refund), String.class));
		assertEquals("refunded", db.queryForObject("SELECT status FROM payments WHERE order_id = :o", Map.of("o", f.order()), String.class));

		Fixture g = newOrder();
		pay(g);
		stubStatus(g.order(), "PAID", "220.00");
		gateway.verifyCyberforge(g.order());
		UUID refund2 = UUID.randomUUID();
		db.update("INSERT INTO refunds (id, order_id, status, amount) VALUES (:id, :o, 'approved', 100)",
				new MapSqlParameterSource("id", refund2).addValue("o", g.order()));
		String id2 = UUID.randomUUID().toString();
		webhook(id2, event(id2, "refund.failed", g.order(), paymentId(g.order()), "FAILED"), SECRET, java.time.Instant.now().getEpochSecond())
				.andExpect(status().isOk());
		assertEquals("failed", db.queryForObject("SELECT status FROM refunds WHERE id = :id", Map.of("id", refund2), String.class));
	}

	@Test
	void lookupFallsBackToExternalRefForPaymentsStartedBeforePaymentIdsWereStored() {
		Fixture f = newOrder();
		pay(f);
		db.update("UPDATE payments SET provider_ref = :r WHERE order_id = :o", new MapSqlParameterSource("o", f.order()).addValue("r", f.order().toString()));
		stubStatus(f.order(), "PAID", "220.00");
		gateway.verifyCyberforge(f.order());
		assertEquals("paid", orderStatus(f.order()));
		cf.verify(getRequestedFor(urlPathEqualTo("/v1/payments")).withQueryParam("externalRef", equalTo(f.order().toString())));
	}

	@Test
	void buyerCanAskForVerificationButAnotherBuyerCannot() throws Exception {
		stubInitiate();
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "220.00");
		UUID other = newUser("buyer");
		mvc.perform(post("/api/v1/orders/" + f.order() + "/cyberforge/verify").header("Authorization", bearer(other)))
				.andExpect(status().isForbidden());
		assertNotEquals("paid", orderStatus(f.order()));
		mvc.perform(post("/api/v1/orders/" + f.order() + "/cyberforge/verify").header("Authorization", bearer(f.buyer())))
				.andExpect(status().isOk());
		assertEquals("paid", orderStatus(f.order()));
	}

	String bearer(UUID id) {
		String phone = db.queryForObject("SELECT phone FROM users WHERE id = :id", Map.of("id", id), String.class);
		return "Bearer " + jwt.accessToken(id, "buyer", phone, Map.of());
	}

	@Test
	void refundGoesThroughCyberforgePayForACyberforgePaidOrder() {
		stubInitiate();
		Fixture f = newOrder();
		pay(f);
		stubStatus(f.order(), "PAID", "220.00");
		gateway.verifyCyberforge(f.order());
		String cfId = paymentId(f.order());
		stubStatus(f.order(), "PAID", "220.00");
		cf.stubFor(WireMock.post(urlEqualTo("/v1/payments/" + cfId + "/refunds"))
				.willReturn(okJson("{\"id\":\"" + UUID.randomUUID() + "\",\"paymentId\":\"" + cfId + "\",\"amount\":100.00,\"status\":\"PENDING\"}")));
		assertEquals("sent", gateway.providerRefund(f.order(), new BigDecimal("100.00"), "Event cancelled"));
		cf.verify(WireMock.postRequestedFor(urlEqualTo("/v1/payments/" + cfId + "/refunds"))
				.withHeader("Idempotency-Key", equalTo("azantix-refund-" + f.order()))
				.withRequestBody(matchingJsonPath("$.amount")));
	}

	@Test
	void outageGivesAFriendlyMessageAndFallsBackOnlyWhenEnabled() {
		cf.stubFor(WireMock.post(urlEqualTo("/v1/payments")).atPriority(1).willReturn(aResponse().withStatus(503)));
		Fixture f = newOrder();
		ApiException e = assertThrows(ApiException.class, () -> pay(f));
		assertTrue(e.getMessage().contains("temporarily unavailable"));
		assertEquals("held", orderStatus(f.order()));

		cf.stop();
		try {
			ApiException down = assertThrows(ApiException.class, () -> pay(newOrder()));
			assertTrue(down.getMessage().contains("temporarily unavailable"));
		} finally {
			cf.start();
			System.setProperty("CYBERFORGE_PAY_BASE_URL", cf.baseUrl());
		}

		System.setProperty("CYBERFORGE_PAY_FALLBACK", "true");
		try {
			Fixture g = newOrder();
			cf.stubFor(WireMock.post(urlEqualTo("/v1/payments")).atPriority(1).willReturn(aResponse().withStatus(503)));
			Map<String, Object> out = pay(g);
			assertEquals("cyberforge", out.get("fallbackFrom"));
			assertEquals("peach", out.get("provider"), "falls back to Peach");
			assertEquals("peach", provider(g.order()));
			assertEquals(Boolean.TRUE, out.get("simulated"), "the dev profile stands in for Peach with the simulated checkout");
			assertTrue(String.valueOf(out.get("checkoutUrl")).contains("/api/v1/test-pay/"));
		} finally {
			System.clearProperty("CYBERFORGE_PAY_FALLBACK");
		}
	}
}
