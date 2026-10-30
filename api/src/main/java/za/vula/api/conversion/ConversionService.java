package za.vula.api.conversion;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.User;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.NotifyService;

@Service
public class ConversionService {
	private final NamedParameterJdbcTemplate db;
	private final AuthService auth;
	private final CatalogService catalog;
	private final NotifyService notify;
	private final VulaProperties props;

	public ConversionService(NamedParameterJdbcTemplate db, AuthService auth, CatalogService catalog, NotifyService notify,
			VulaProperties props) {
		this.db = db;
		this.auth = auth;
		this.catalog = catalog;
		this.notify = notify;
		this.props = props;
	}

	/** The buyer opts in (or out) on their own order. */
	@Transactional
	public Map<String, Object> optIn(User user, UUID orderId, boolean on, String channel) {
		String ch;
		try {
			ch = on ? ConversionRules.channel(channel) : null;
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		int n = db.update("UPDATE orders SET reminder_opt_in = :on, reminder_channel = :ch WHERE id = :id AND user_id = :u",
				new MapSqlParameterSource().addValue("on", on).addValue("ch", ch).addValue("id", orderId).addValue("u", user.getId()));
		if (n == 0) throw ApiException.notFound("Order not found");
		return Map.of("reminder", on, "channel", ch == null ? "" : ch);
	}

	@Scheduled(fixedDelayString = "${VULA_CART_REMINDER_MS:300000}")
	@Transactional
	public int sendDue() {
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT o.id, o.user_id, o.status, o.reminder_channel, o.hold_expires_at, e.title, e.slug, e.status AS event_status,
				  EXISTS (SELECT 1 FROM orders p WHERE p.user_id = o.user_id AND p.event_id = o.event_id AND p.status = 'paid'
				          AND p.created_at > o.created_at) AS bought
				FROM orders o JOIN events e ON e.id = o.event_id
				WHERE o.reminder_opt_in AND o.reminded_at IS NULL AND o.status = 'expired'
				  AND o.hold_expires_at > :since LIMIT 200
				""", new MapSqlParameterSource("since", Timestamp.from(now.minus(ConversionRules.WINDOW).toInstant())));
		int sent = 0;
		for (Map<String, Object> r : rows) {
			OffsetDateTime exp = ((Timestamp) r.get("hold_expires_at")).toInstant().atOffset(ZoneOffset.UTC);
			boolean onSale = "published".equals(r.get("event_status"));
			if (!ConversionRules.due((String) r.get("status"), true, null, exp, Boolean.TRUE.equals(r.get("bought")), onSale, now)) {
				continue;
			}
			User u = auth.require((UUID) r.get("user_id"));
			String link = props.publicWeb().replaceAll("/$", "") + "/events/" + r.get("slug");
			notify.send(u, (String) r.get("reminder_channel"), "cart_reminder", ConversionRules.message((String) r.get("title"), link));
			db.update("UPDATE orders SET reminded_at = now() WHERE id = :id", new MapSqlParameterSource("id", r.get("id")));
			sent++;
		}
		return sent;
	}

	public Map<String, Object> pixels(UUID eventId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT meta_pixel_id, google_tag_id FROM event_pixels WHERE event_id = :e",
				new MapSqlParameterSource("e", eventId));
		Map<String, Object> out = new HashMap<>();
		out.put("metaPixelId", rows.isEmpty() ? null : rows.get(0).get("meta_pixel_id"));
		out.put("googleTagId", rows.isEmpty() ? null : rows.get(0).get("google_tag_id"));
		return out;
	}

	@Transactional
	public Map<String, Object> setPixels(User user, UUID eventId, String meta, String google) {
		catalog.owned(user, eventId);
		String m;
		String g;
		try {
			m = ConversionRules.metaPixel(meta);
			g = ConversionRules.googleTag(google);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		db.update("""
				INSERT INTO event_pixels (event_id, meta_pixel_id, google_tag_id) VALUES (:e, :m, :g)
				ON CONFLICT (event_id) DO UPDATE SET meta_pixel_id = :m, google_tag_id = :g, updated_at = now()
				""", new MapSqlParameterSource().addValue("e", eventId).addValue("m", m).addValue("g", g));
		return pixels(eventId);
	}
}
