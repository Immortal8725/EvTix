package za.vula.api.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;

@Service
public class WhatsAppService implements WhatsAppBot.Lookup {
	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	private final ObjectMapper json = new ObjectMapper();
	private final WhatsAppCloud cloud = WhatsAppCloud.fromEnv();

	private final za.vula.api.service.CommerceService commerce;
	private final za.vula.api.repo.UserRepo users;
	private final org.springframework.transaction.support.TransactionTemplate tx;

	public WhatsAppService(NamedParameterJdbcTemplate db, VulaProperties props, @org.springframework.context.annotation.Lazy za.vula.api.service.CommerceService commerce,
			za.vula.api.repo.UserRepo users, org.springframework.transaction.PlatformTransactionManager tx) {
		this.tx = new org.springframework.transaction.support.TransactionTemplate(tx);
		this.tx.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
		this.db = db;
		this.props = props;
		this.commerce = commerce;
		this.users = users;
	}

	@Override
	public List<WhatsAppBot.TypeCard> types(UUID eventId) {
		return db.queryForList("SELECT id, name, price, quantity_available FROM ticket_types WHERE event_id = :e AND coalesce(description, '') <> 'seated-section' "
				+ "AND (sale_end IS NULL OR sale_end > now()) ORDER BY price, name LIMIT 9", Map.of("e", eventId)).stream()
				.map(r -> new WhatsAppBot.TypeCard((UUID) r.get("id"), (String) r.get("name"), (java.math.BigDecimal) r.get("price"),
						((Number) r.get("quantity_available")).intValue()))
				.toList();
	}

	/** The webhook is signed by Meta, so the sender's number is trusted. Payment still needs sign-in on the web. */
	@Override
	public UUID hold(String phone, UUID eventId, UUID typeId, int qty) {
		var user = users.findByPhone(phone);
		if (user.isEmpty()) {
			return null;
		}
		try {
			// Own transaction, so a failed hold (sold out, limits) can't roll back the chat log.
			return tx.execute(st -> UUID.fromString(commerce.createOrder(user.get(), eventId,
					List.of(Map.of("ticketTypeId", typeId.toString(), "quantity", String.valueOf(qty))), null).get("id").toString()));
		} catch (RuntimeException e) {
			return null;
		}
	}

	public String verify(String mode, String token, String challenge) {
		String expected = System.getenv("WHATSAPP_VERIFY_TOKEN");
		if (!"subscribe".equals(mode) || expected == null || expected.isBlank() || !za.vula.api.common.Util.timingSafeEq(expected, token)) {
			throw ApiException.forbidden("Webhook verification failed");
		}
		return challenge;
	}

	@Transactional
	public Map<String, Object> inbound(String raw, String signature) {
		String secret = System.getenv("WHATSAPP_APP_SECRET");
		boolean demo = za.vula.api.payments.SimulatedPay.enabled(props);
		if (!(demo && (secret == null || secret.isBlank())) && !WhatsAppBot.signatureOk(secret, raw, signature)) {
			throw ApiException.unauthorized("Bad WhatsApp signature");
		}
		JsonNode root;
		try {
			root = json.readTree(raw);
		} catch (Exception e) {
			throw ApiException.bad("Not JSON");
		}
		int handled = 0;
		for (JsonNode entry : root.path("entry")) {
			for (JsonNode change : entry.path("changes")) {
				for (JsonNode m : change.path("value").path("messages")) {
					if (!"text".equals(m.path("type").asText()) && !"interactive".equals(m.path("type").asText())) {
						continue;
					}
					String text = m.path("text").path("body").asText(m.path("interactive").path("button_reply").path("title").asText(""));
					if (handle(m.path("id").asText(), m.path("from").asText(), text) != null) {
						handled++;
					}
				}
			}
		}
		return Map.of("ok", true, "handled", handled, "live", cloud.live());
	}

	/** Handles one message once. Returns the reply, or null for a repeat delivery. */
	String handle(String messageId, String waId, String text) {
		int fresh = db.update("INSERT INTO whatsapp_inbound (message_id, phone, body) VALUES (:id, :p, :b) ON CONFLICT DO NOTHING",
				new MapSqlParameterSource("id", messageId).addValue("p", waId).addValue("b", text));
		if (fresh == 0) {
			return null;
		}
		var s = db.queryForList("SELECT last_event_ids, picked_event_id FROM whatsapp_sessions WHERE phone = :p", Map.of("p", waId));
		List<UUID> shown = new ArrayList<>();
		UUID picked = null;
		if (!s.isEmpty()) {
			String ids = (String) s.get(0).get("last_event_ids");
			if (ids != null && !ids.isBlank()) {
				Arrays.stream(ids.split(",")).map(UUID::fromString).forEach(shown::add);
			}
			picked = (UUID) s.get(0).get("picked_event_id");
		}
		WhatsAppBot.Reply r = WhatsAppBot.reply(WhatsAppBot.toE164(waId), text, shown, picked, this, props.publicWeb());
		db.update("INSERT INTO whatsapp_sessions (phone, last_event_ids, picked_event_id, updated_at) VALUES (:p, :ids, :pk, now()) "
				+ "ON CONFLICT (phone) DO UPDATE SET last_event_ids = :ids, picked_event_id = :pk, updated_at = now()",
				new MapSqlParameterSource("p", waId).addValue("ids", String.join(",", r.shownEventIds().stream().map(UUID::toString).toList()))
						.addValue("pk", r.pickedEventId()));
		db.update("UPDATE whatsapp_inbound SET reply = :r WHERE message_id = :id", Map.of("r", r.text(), "id", messageId));
		cloud.send(waId, r.text());
		return r.text();
	}

	private static final String CARD = "SELECT e.id, e.title, e.slug, e.city, e.start_date_time, "
			+ "(SELECT min(tt.price) FROM ticket_types tt WHERE tt.event_id = e.id) AS from_price FROM events e ";

	private WhatsAppBot.EventCard card(Map<String, Object> r) {
		return new WhatsAppBot.EventCard((UUID) r.get("id"), (String) r.get("title"), (String) r.get("slug"), (String) r.get("city"),
				r.get("start_date_time") instanceof java.sql.Timestamp ts ? ts.toInstant().atOffset(java.time.ZoneOffset.UTC) : (java.time.OffsetDateTime) r.get("start_date_time"),
				(java.math.BigDecimal) r.get("from_price"));
	}

	@Override
	public List<WhatsAppBot.EventCard> search(String q, int limit) {
		return db.queryForList(CARD + "WHERE e.status = 'published' AND e.start_date_time > now() AND coalesce(e.student_gated, false) = false "
				+ "AND (:q = '' OR e.title ILIKE :like OR e.city ILIKE :like OR e.category ILIKE :like OR e.venue_name ILIKE :like) "
				+ "ORDER BY e.start_date_time LIMIT :n", new MapSqlParameterSource("q", q).addValue("like", "%" + q + "%").addValue("n", limit))
				.stream().map(this::card).toList();
	}

	@Override
	public WhatsAppBot.EventCard event(UUID id) {
		var rows = db.queryForList(CARD + "WHERE e.id = :id AND e.status = 'published' AND e.start_date_time > now()", Map.of("id", id));
		return rows.isEmpty() ? null : card(rows.get(0));
	}

	@Override
	public List<WhatsAppBot.TicketCard> ticketsForPhone(String phone) {
		return db.queryForList("SELECT t.id, e.title, e.start_date_time FROM tickets t JOIN events e ON e.id = t.event_id JOIN users u ON u.id = t.user_id "
				+ "WHERE u.phone = :p AND t.status = 'valid' AND e.end_date_time > now() ORDER BY e.start_date_time LIMIT 5", Map.of("p", phone)).stream()
				.map(r -> new WhatsAppBot.TicketCard((UUID) r.get("id"), (String) r.get("title"),
						r.get("start_date_time") instanceof java.sql.Timestamp ts ? ts.toInstant().atOffset(java.time.ZoneOffset.UTC) : (java.time.OffsetDateTime) r.get("start_date_time")))
				.toList();
	}
}
