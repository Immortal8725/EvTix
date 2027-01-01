package za.vula.api.checkout;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;

/**
 * Records checkout drop-off stages without changing payment behaviour.
 * Tracking failures are logged and swallowed so checkout and settlement stay unaffected.
 */
@Service
public class CheckoutFunnelService {
	private static final Logger log = LoggerFactory.getLogger(CheckoutFunnelService.class);
	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();

	public CheckoutFunnelService(NamedParameterJdbcTemplate db, VulaProperties props) {
		this.db = db;
		this.props = props;
	}

	public void startedByOrder(UUID orderId) {
		safe(() -> createFromOrder(orderId));
	}

	public void redirectedByOrder(UUID orderId, String provider, String providerRef) {
		safe(() -> {
			Map<String, Object> row = createFromOrder(orderId);
			if (row == null) {
				return;
			}
			UUID attemptId = (UUID) row.get("id");
			db.update("""
					UPDATE checkout_attempts
					SET provider = COALESCE(:provider, provider),
					    provider_ref = COALESCE(:ref, provider_ref),
					    redirected = TRUE,
					    redirected_at = COALESCE(redirected_at, NOW()),
					    last_activity_at = NOW(),
					    updated_at = NOW()
					WHERE id = :id
					""", params().addValue("provider", provider).addValue("ref", providerRef).addValue("id", attemptId));
			advance(attemptId, CheckoutFunnelRules.REDIRECTED, provider, null, null);
		});
	}

	public void started(Order order, Event event) {
		safe(() -> {
			if (order == null || event == null || "door".equals(order.getChannel())) {
				return;
			}
			ensureAttempt(order, event);
		});
	}

	public void redirected(Order order, Event event, String provider, String providerRef) {
		safe(() -> {
			if (order == null || event == null) {
				return;
			}
			UUID attemptId = ensureAttempt(order, event);
			if (attemptId == null) {
				return;
			}
			db.update("""
					UPDATE checkout_attempts
					SET provider = COALESCE(:provider, provider),
					    provider_ref = COALESCE(:ref, provider_ref),
					    redirected = TRUE,
					    redirected_at = COALESCE(redirected_at, NOW()),
					    last_activity_at = NOW(),
					    updated_at = NOW()
					WHERE id = :id
					""", params().addValue("provider", provider).addValue("ref", providerRef).addValue("id", attemptId));
			advance(attemptId, CheckoutFunnelRules.REDIRECTED, provider, null, null);
		});
	}

	public void outcome(UUID orderId, boolean ok, String provider, String channel, String reason) {
		safe(() -> {
			if (orderId == null) {
				return;
			}
			Map<String, Object> row = attemptByOrder(orderId);
			if (row == null) {
				row = createFromOrder(orderId);
			}
			if (row == null) {
				return;
			}
			UUID attemptId = (UUID) row.get("id");
			String stage = ok ? CheckoutFunnelRules.PAID
					: (reason != null && !reason.isBlank() ? CheckoutFunnelRules.DECLINED : CheckoutFunnelRules.FAILED);
			if (channel != null || provider != null) {
				db.update("""
						UPDATE checkout_attempts
						SET channel = COALESCE(:channel, channel),
						    provider = COALESCE(:provider, provider),
						    updated_at = NOW()
						WHERE id = :id
						""", params().addValue("channel", channel).addValue("provider", provider).addValue("id", attemptId));
			}
			advance(attemptId, stage, provider, channel, ok ? null : CheckoutFunnelRules.sanitiseReason(reason));
		});
	}

	public void paystackOutcome(UUID orderId, boolean ok, JsonNode data) {
		CheckoutFunnelRules.PaystackOutcome parsed = CheckoutFunnelRules.parsePaystack(data, ok);
		safe(() -> {
			Map<String, Object> row = attemptByOrder(orderId);
			if (row == null) {
				row = createFromOrder(orderId);
			}
			if (row == null) {
				return;
			}
			UUID attemptId = (UUID) row.get("id");
			db.update("""
					UPDATE checkout_attempts
					SET channel = COALESCE(:channel, channel),
					    provider = COALESCE(provider, 'paystack'),
					    updated_at = NOW()
					WHERE id = :id
					""", params().addValue("channel", parsed.channel()).addValue("id", attemptId));
			if (!advance(attemptId, parsed.stage(), "paystack", parsed.channel(), parsed.reason()) && parsed.reason() != null) {
				// The generic settlement already recorded this outcome; keep the gateway's own reason.
				db.update("""
						UPDATE checkout_attempts SET failure_reason = :r, updated_at = NOW()
						WHERE id = :id AND stage IN ('DECLINED', 'FAILED')
						""", params().addValue("r", parsed.reason()).addValue("id", attemptId));
				db.update("""
						UPDATE checkout_stage_events SET reason = :r
						WHERE attempt_id = :id AND stage IN ('DECLINED', 'FAILED')
						""", params().addValue("r", parsed.reason()).addValue("id", attemptId));
			}
		});
	}

	@Transactional
	public Map<String, Object> savePreference(User user, UUID orderId, String raw) {
		if (user == null) {
			throw ApiException.unauthorized("Sign in to answer");
		}
		String preference;
		try {
			preference = CheckoutFunnelRules.preference(raw);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		List<Map<String, Object>> orders = db.queryForList(
				"SELECT id, user_id, status FROM orders WHERE id = :id", params().addValue("id", orderId));
		if (orders.isEmpty()) {
			throw ApiException.notFound("Order not found");
		}
		Map<String, Object> order = orders.get(0);
		UUID owner = (UUID) order.get("user_id");
		if (!owner.equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Not your order");
		}
		Map<String, Object> attempt = attemptByOrder(orderId);
		if (attempt == null) {
			attempt = createFromOrder(orderId);
		}
		if (attempt == null) {
			throw ApiException.notFound("Checkout attempt not found");
		}
		db.update("""
				UPDATE checkout_attempts
				SET preference = :p, preference_at = NOW(), updated_at = NOW()
				WHERE id = :id
				""", params().addValue("p", preference).addValue("id", attempt.get("id")));
		return followUp(user, orderId);
	}

	public Map<String, Object> followUp(User user, UUID orderId) {
		if (user == null) {
			throw ApiException.unauthorized("Sign in to continue");
		}
		List<Map<String, Object>> orders = db.queryForList(
				"SELECT id, user_id, status FROM orders WHERE id = :id", params().addValue("id", orderId));
		if (orders.isEmpty()) {
			throw ApiException.notFound("Order not found");
		}
		Map<String, Object> order = orders.get(0);
		if (!((UUID) order.get("user_id")).equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Not your order");
		}
		Map<String, Object> attempt = attemptByOrder(orderId);
		String status = String.valueOf(order.get("status"));
		String stage = attempt == null ? null : (String) attempt.get("stage");
		boolean show = !"paid".equals(status) && !"claimed".equals(status) && !"resold".equals(status)
				&& ("failed".equals(status) || "expired".equals(status) || "payment_pending".equals(status)
						|| CheckoutFunnelRules.ABANDONED.equals(stage) || CheckoutFunnelRules.DECLINED.equals(stage)
						|| CheckoutFunnelRules.FAILED.equals(stage));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("show", show);
		out.put("orderStatus", status);
		out.put("stage", stage);
		out.put("preference", attempt == null ? null : attempt.get("preference"));
		List<Map<String, String>> options = new ArrayList<>();
		for (String key : CheckoutFunnelRules.PREFERENCES) {
			options.add(Map.of("id", key, "label", CheckoutFunnelRules.preferenceLabel(key)));
		}
		out.put("options", options);
		return out;
	}

	@Scheduled(fixedDelayString = "${VULA_CHECKOUT_ABANDON_MS:300000}", initialDelay = 90_000)
	public void markAbandoned() {
		try {
			OffsetDateTime cutoff = OffsetDateTime.now(ZoneOffset.UTC).minus(CheckoutFunnelRules.ABANDON_AFTER);
			List<Map<String, Object>> rows = db.queryForList("""
					SELECT a.id, a.order_id, a.provider, a.provider_ref, a.stage, o.status AS order_status
					FROM checkout_attempts a
					JOIN orders o ON o.id = a.order_id
					WHERE a.stage IN ('STARTED', 'REDIRECTED_TO_PAYSTACK')
					  AND a.last_activity_at < :cutoff
					ORDER BY a.last_activity_at
					LIMIT 200
					""", params().addValue("cutoff", Timestamp.from(cutoff.toInstant())));
			for (Map<String, Object> row : rows) {
				resolveStale(row);
			}
		} catch (Exception e) {
			log.warn("Checkout abandonment sweep skipped: {}", e.getClass().getSimpleName());
		}
	}

	private void resolveStale(Map<String, Object> row) {
		UUID attemptId = (UUID) row.get("id");
		String orderStatus = String.valueOf(row.get("order_status"));
		if ("paid".equals(orderStatus) || "claimed".equals(orderStatus) || "resold".equals(orderStatus)) {
			advance(attemptId, CheckoutFunnelRules.PAID, (String) row.get("provider"), null, null);
			return;
		}
		String provider = (String) row.get("provider");
		String ref = (String) row.get("provider_ref");
		if ("paystack".equals(provider) && ref != null && !ref.isBlank()) {
			JsonNode data = verifyPaystack(ref);
			if (data != null) {
				String status = data.path("status").asText("");
				if ("success".equalsIgnoreCase(status)) {
					// Do not change the order. Only avoid calling a confirmed Paystack success abandoned.
					db.update("UPDATE checkout_attempts SET channel = COALESCE(:c, channel), updated_at = NOW() WHERE id = :id",
							params().addValue("c", CheckoutFunnelRules.normaliseChannel(text(data, "channel"))).addValue("id", attemptId));
					return;
				}
				if ("failed".equalsIgnoreCase(status)) {
					CheckoutFunnelRules.PaystackOutcome parsed = CheckoutFunnelRules.parsePaystack(data, false);
					advance(attemptId, CheckoutFunnelRules.DECLINED, "paystack", parsed.channel(), parsed.reason());
					return;
				}
			}
		}
		if ("failed".equals(orderStatus)) {
			advance(attemptId, CheckoutFunnelRules.FAILED, provider, null, "Payment failed");
			return;
		}
		advance(attemptId, CheckoutFunnelRules.ABANDONED, provider, null, null);
	}

	private JsonNode verifyPaystack(String reference) {
		try {
			String secret = props.payments() == null ? null : props.payments().paystackSecret();
			if (secret == null || secret.isBlank()) {
				return null;
			}
			String json = http.get()
					.uri("https://api.paystack.co/transaction/verify/{reference}", reference)
					.header("Authorization", "Bearer " + secret)
					.accept(MediaType.APPLICATION_JSON)
					.retrieve()
					.body(String.class);
			return mapper.readTree(json == null ? "{}" : json).path("data");
		} catch (Exception e) {
			log.warn("Paystack verify unavailable for checkout tracking");
			return null;
		}
	}

	private UUID ensureAttempt(Order order, Event event) {
		db.update("""
				INSERT INTO checkout_attempts (order_id, event_id, organizer_id, buyer_id, amount, currency, stage)
				VALUES (:order, :event, :org, :buyer, :amount, :currency, 'STARTED')
				ON CONFLICT (order_id) DO NOTHING
				""", params()
				.addValue("order", order.getId())
				.addValue("event", event.getId())
				.addValue("org", event.getOrganizerId())
				.addValue("buyer", order.getUserId())
				.addValue("amount", order.getTotal() == null ? BigDecimal.ZERO : order.getTotal())
				.addValue("currency", order.getCurrency() == null ? "ZAR" : order.getCurrency()));
		Map<String, Object> row = attemptByOrder(order.getId());
		if (row == null) {
			return null;
		}
		UUID id = (UUID) row.get("id");
		db.update("""
				INSERT INTO checkout_stage_events (attempt_id, stage)
				VALUES (:id, 'STARTED')
				ON CONFLICT (attempt_id, stage) DO NOTHING
				""", params().addValue("id", id));
		return id;
	}

	private Map<String, Object> createFromOrder(UUID orderId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT o.id, o.user_id, o.event_id, o.total, o.currency, o.channel, e.organizer_id
				FROM orders o JOIN events e ON e.id = o.event_id
				WHERE o.id = :id
				""", params().addValue("id", orderId));
		if (rows.isEmpty() || "door".equals(rows.get(0).get("channel"))) {
			return null;
		}
		Map<String, Object> o = rows.get(0);
		db.update("""
				INSERT INTO checkout_attempts (order_id, event_id, organizer_id, buyer_id, amount, currency, stage)
				VALUES (:order, :event, :org, :buyer, :amount, :currency, 'STARTED')
				ON CONFLICT (order_id) DO NOTHING
				""", params()
				.addValue("order", orderId)
				.addValue("event", o.get("event_id"))
				.addValue("org", o.get("organizer_id"))
				.addValue("buyer", o.get("user_id"))
				.addValue("amount", o.get("total"))
				.addValue("currency", o.get("currency") == null ? "ZAR" : o.get("currency")));
		Map<String, Object> row = attemptByOrder(orderId);
		if (row != null) {
			db.update("""
					INSERT INTO checkout_stage_events (attempt_id, stage)
					VALUES (:id, 'STARTED')
					ON CONFLICT (attempt_id, stage) DO NOTHING
					""", params().addValue("id", row.get("id")));
		}
		return row;
	}

	private boolean advance(UUID attemptId, String next, String provider, String channel, String reason) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT stage FROM checkout_attempts WHERE id = :id", params().addValue("id", attemptId));
		if (rows.isEmpty()) {
			return false;
		}
		String current = (String) rows.get(0).get("stage");
		if (!CheckoutFunnelRules.canTransition(current, next)) {
			return false;
		}
		db.update("""
				UPDATE checkout_attempts
				SET stage = :stage,
				    provider = COALESCE(:provider, provider),
				    channel = COALESCE(:channel, channel),
				    failure_reason = CASE WHEN :stage IN ('DECLINED', 'FAILED') THEN COALESCE(:reason, failure_reason) ELSE failure_reason END,
				    finished_at = CASE WHEN :stage IN ('PAID', 'DECLINED', 'FAILED', 'ABANDONED') THEN NOW() ELSE finished_at END,
				    last_activity_at = NOW(),
				    updated_at = NOW()
				WHERE id = :id
				""", params()
				.addValue("stage", next)
				.addValue("provider", provider)
				.addValue("channel", channel)
				.addValue("reason", reason)
				.addValue("id", attemptId));
		db.update("""
				INSERT INTO checkout_stage_events (attempt_id, stage, provider, channel, reason)
				VALUES (:id, :stage, :provider, :channel, :reason)
				ON CONFLICT (attempt_id, stage) DO NOTHING
				""", params()
				.addValue("id", attemptId)
				.addValue("stage", next)
				.addValue("provider", provider)
				.addValue("channel", channel)
				.addValue("reason", reason));
		return true;
	}

	private Map<String, Object> attemptByOrder(UUID orderId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM checkout_attempts WHERE order_id = :id", params().addValue("id", orderId));
		return rows.isEmpty() ? null : rows.get(0);
	}

	private static MapSqlParameterSource params() {
		return new MapSqlParameterSource();
	}

	private static String text(JsonNode n, String field) {
		if (n == null || n.isMissingNode() || !n.hasNonNull(field)) {
			return null;
		}
		return n.get(field).asText();
	}

	private void safe(Runnable action) {
		try {
			action.run();
		} catch (Exception e) {
			log.warn("Checkout tracking skipped: {}", e.getClass().getSimpleName());
		}
	}
}
