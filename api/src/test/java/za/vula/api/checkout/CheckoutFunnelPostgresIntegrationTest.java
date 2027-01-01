package za.vula.api.checkout;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import za.vula.api.domain.User;
import za.vula.api.security.JwtService;
import za.vula.api.service.AuthService;

/**
 * Checkout drop-off tracking (V87) on a real Postgres migrated by Flyway.
 * Needs VULA_TEST_DB_URL pointing at a throwaway Postgres (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class CheckoutFunnelPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired CheckoutFunnelService funnel;
	@Autowired CheckoutReportService reports;
	@Autowired MockMvc mvc;
	@Autowired JwtService jwt;
	@Autowired AuthService auth;
	final ObjectMapper mapper = new ObjectMapper();

	UUID newUser(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, 'Funnel', :r)",
				new MapSqlParameterSource("id", id).addValue("p", "07" + digits.substring(0, 8)).addValue("r", role));
		return id;
	}

	UUID newEvent() {
		UUID owner = newUser("organizer");
		UUID org = UUID.randomUUID();
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email, status)
				VALUES (:id, :u, 'Funnel Org', 'individual', 'Bank', '1234', 'Organiser', 'org@example.com', 'approved')
				""", new MapSqlParameterSource("id", org).addValue("u", owner));
		UUID event = UUID.randomUUID();
		db.update("""
				INSERT INTO events (id, organizer_id, title, slug, description, category, start_date_time, end_date_time,
				                    venue_name, venue_address, city, status, total_capacity)
				VALUES (:id, :o, 'Funnel Night', :s, 'Desc', 'music', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days',
				        'Venue', 'Address', 'Pretoria', 'published', 100)
				""", new MapSqlParameterSource("id", event).addValue("o", org).addValue("s", "funnel-" + event.toString().substring(0, 8)));
		return event;
	}

	UUID newOrder(UUID buyer, UUID event, String status) {
		UUID id = UUID.randomUUID();
		db.update("""
				INSERT INTO orders (id, user_id, event_id, status, subtotal, platform_fee, total, hold_expires_at)
				VALUES (:id, :u, :e, :st, 200, 20, 220, NOW() + INTERVAL '10 minutes')
				""", new MapSqlParameterSource("id", id).addValue("u", buyer).addValue("e", event).addValue("st", status));
		return id;
	}

	String stage(UUID order) {
		return db.queryForObject("SELECT stage FROM checkout_attempts WHERE order_id = :o", Map.of("o", order), String.class);
	}

	long stageEvents(UUID order) {
		return db.queryForObject("""
				SELECT COUNT(*) FROM checkout_stage_events s JOIN checkout_attempts a ON a.id = s.attempt_id WHERE a.order_id = :o
				""", Map.of("o", order), Long.class);
	}

	String bearer(UUID id, String role) {
		String phone = db.queryForObject("SELECT phone FROM users WHERE id = :id", Map.of("id", id), String.class);
		return "Bearer " + jwt.accessToken(id, role, phone, Map.of());
	}

	@Test
	void flywayAppliedV87() {
		assertEquals(1, db.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE version = '87' AND success", Map.of(), Integer.class));
	}

	@Test
	void recordsStagesOnceAndKeepsPaidFinal() throws Exception {
		UUID buyer = newUser("buyer");
		UUID order = newOrder(buyer, newEvent(), "held");
		funnel.startedByOrder(order);
		funnel.startedByOrder(order);
		assertEquals("STARTED", stage(order));
		assertEquals(1, stageEvents(order));
		assertEquals(1L, db.queryForObject("SELECT COUNT(*) FROM checkout_attempts WHERE order_id = :o", Map.of("o", order), Long.class));

		funnel.redirectedByOrder(order, "paystack", "VULA-" + order);
		funnel.redirectedByOrder(order, "paystack", "VULA-" + order);
		assertEquals("REDIRECTED_TO_PAYSTACK", stage(order));
		assertEquals(2, stageEvents(order));

		var data = mapper.readTree("{\"status\":\"success\",\"channel\":\"card\",\"gateway_response\":\"Successful\"}");
		funnel.paystackOutcome(order, true, data);
		funnel.paystackOutcome(order, true, data);
		assertEquals("PAID", stage(order));
		assertEquals("card", db.queryForObject("SELECT channel FROM checkout_attempts WHERE order_id = :o", Map.of("o", order), String.class));
		assertEquals(3, stageEvents(order));

		funnel.outcome(order, false, "paystack", null, "late failure");
		funnel.redirectedByOrder(order, "paystack", "VULA-" + order);
		assertEquals("PAID", stage(order), "a paid checkout never moves backwards");
	}

	@Test
	void declinedKeepsGatewayReasonAndCanStillBePaidLater() throws Exception {
		UUID order = newOrder(newUser("buyer"), newEvent(), "payment_pending");
		funnel.startedByOrder(order);
		funnel.redirectedByOrder(order, "paystack", "VULA-" + order);
		funnel.outcome(order, false, null, null, "paystack declined");
		funnel.paystackOutcome(order, false, mapper.readTree("{\"status\":\"failed\",\"channel\":\"bank\",\"gateway_response\":\"Insufficient funds\"}"));
		assertEquals("DECLINED", stage(order));
		Map<String, Object> row = db.queryForMap("SELECT failure_reason, channel FROM checkout_attempts WHERE order_id = :o", Map.of("o", order));
		assertEquals("Insufficient funds", row.get("failure_reason"));
		assertEquals("bank_transfer", row.get("channel"));
		funnel.outcome(order, true, null, null, null);
		assertEquals("PAID", stage(order));
	}

	@Test
	void staleCheckoutsBecomeAbandonedButRecentOrPaidOnesDoNot() {
		UUID event = newEvent();
		UUID stale = newOrder(newUser("buyer"), event, "expired");
		UUID recent = newOrder(newUser("buyer"), event, "payment_pending");
		UUID paidLate = newOrder(newUser("buyer"), event, "paid");
		for (UUID o : List.of(stale, recent, paidLate)) {
			funnel.startedByOrder(o);
			funnel.redirectedByOrder(o, "peach", "ref-" + o);
		}
		db.update("UPDATE checkout_attempts SET last_activity_at = NOW() - INTERVAL '50 minutes' WHERE order_id IN (:a, :b)",
				new MapSqlParameterSource("a", stale).addValue("b", paidLate));
		db.update("UPDATE checkout_attempts SET last_activity_at = NOW() - INTERVAL '20 minutes' WHERE order_id = :a", Map.of("a", recent));
		funnel.markAbandoned();
		funnel.markAbandoned();
		assertEquals("ABANDONED", stage(stale));
		assertEquals("REDIRECTED_TO_PAYSTACK", stage(recent));
		assertEquals("PAID", stage(paidLate), "an order that is paid is never marked abandoned");
		assertEquals(3, stageEvents(stale));
	}

	@Test
	void preferenceIsOnePerAttemptChangeableAndOnlyForTheBuyer() throws Exception {
		UUID buyer = newUser("buyer");
		UUID other = newUser("buyer");
		UUID order = newOrder(buyer, newEvent(), "failed");
		funnel.startedByOrder(order);
		funnel.outcome(order, false, null, null, "Declined");

		mvc.perform(get("/api/v1/orders/" + order + "/checkout-follow-up").header("Authorization", bearer(buyer, "buyer")))
				.andExpect(status().isOk());
		User buyerUser = auth.require(buyer);
		assertEquals(true, funnel.followUp(buyerUser, order).get("show"));

		mvc.perform(post("/api/v1/orders/" + order + "/payment-preference").header("Authorization", bearer(buyer, "buyer"))
				.contentType(MediaType.APPLICATION_JSON).content("{\"preference\":\"snapscan_zapper\"}"))
				.andExpect(status().isOk());
		mvc.perform(post("/api/v1/orders/" + order + "/payment-preference").header("Authorization", bearer(buyer, "buyer"))
				.contentType(MediaType.APPLICATION_JSON).content("{\"preference\":\"cash_shop\"}"))
				.andExpect(status().isOk());
		assertEquals("cash_shop", funnel.followUp(buyerUser, order).get("preference"));
		assertEquals(1L, db.queryForObject("SELECT COUNT(*) FROM checkout_attempts WHERE order_id = :o AND preference IS NOT NULL",
				Map.of("o", order), Long.class));

		mvc.perform(post("/api/v1/orders/" + order + "/payment-preference").header("Authorization", bearer(other, "buyer"))
				.contentType(MediaType.APPLICATION_JSON).content("{\"preference\":\"card\"}"))
				.andExpect(status().isForbidden());
		mvc.perform(post("/api/v1/orders/" + order + "/payment-preference").header("Authorization", bearer(buyer, "buyer"))
				.contentType(MediaType.APPLICATION_JSON).content("{\"preference\":\"bitcoin\"}"))
				.andExpect(status().isBadRequest());
		mvc.perform(get("/api/v1/orders/" + order + "/checkout-follow-up")).andExpect(status().isUnauthorized());

		UUID paidOrder = newOrder(buyer, newEvent(), "paid");
		funnel.startedByOrder(paidOrder);
		funnel.outcome(paidOrder, true, null, null, null);
		assertEquals(false, funnel.followUp(buyerUser, paidOrder).get("show"));
	}

	@Test
	void reportIsAdminOnlyAndAggregates() throws Exception {
		UUID event = newEvent();
		UUID buyer = newUser("buyer");
		UUID paid = newOrder(buyer, event, "paid");
		UUID abandoned = newOrder(buyer, event, "expired");
		funnel.startedByOrder(paid);
		funnel.redirectedByOrder(paid, "paystack", "VULA-" + paid);
		funnel.outcome(paid, true, "paystack", "card", null);
		funnel.startedByOrder(abandoned);
		funnel.redirectedByOrder(abandoned, "paystack", "VULA-" + abandoned);

		UUID admin = newUser("admin");
		UUID sup = newUser("super_admin");
		UUID organiser = newUser("organizer");
		String url = "/api/v1/admin/checkout?range=7d&eventId=" + event;
		mvc.perform(get(url)).andExpect(status().isUnauthorized());
		mvc.perform(get(url).header("Authorization", bearer(buyer, "buyer"))).andExpect(status().isForbidden());
		mvc.perform(get(url).header("Authorization", bearer(organiser, "organizer"))).andExpect(status().isForbidden());
		mvc.perform(get(url).header("Authorization", bearer(admin, "admin"))).andExpect(status().isOk());
		mvc.perform(get(url).header("Authorization", bearer(sup, "super_admin"))).andExpect(status().isOk());
		mvc.perform(get("/api/v1/admin/checkout.csv?range=7d").header("Authorization", bearer(buyer, "buyer")))
				.andExpect(status().isForbidden());
		String csv = mvc.perform(get("/api/v1/admin/checkout.csv?range=7d&eventId=" + event).header("Authorization", bearer(admin, "admin")))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		assertTrue(csv.startsWith("started_at,order_id,event"));
		assertFalse(csv.contains("buyer"), "CSV has no buyer identifiers");

		Map<String, Object> rep = reports.report("7d", null, null, event.toString(), null);
		assertEquals(2L, ((Number) rep.get("started")).longValue());
		assertEquals(1L, ((Number) rep.get("paid")).longValue());
		assertEquals(50.0, rep.get("conversionPct"));
	}
}
