package za.vula.api.follow;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import za.vula.api.domain.Event;
import za.vula.api.repo.EventRepo;

/** On-sale, low-stock (under 10%) and 24-hour reminders for followers. Each fires once per event. */
@Component
public class FollowAlertJob {
	private static final Logger log = LoggerFactory.getLogger(FollowAlertJob.class);
	private final NamedParameterJdbcTemplate db;
	private final EventRepo events;
	private final FollowService follows;

	public FollowAlertJob(NamedParameterJdbcTemplate db, EventRepo events, FollowService follows) {
		this.db = db;
		this.events = events;
		this.follows = follows;
	}

	@Scheduled(fixedDelayString = "${VULA_FOLLOW_ALERTS_MS:300000}", initialDelay = 60_000)
	public void run() {
		try {
			tick(OffsetDateTime.now());
		} catch (RuntimeException e) {
			log.warn("Follow alert job failed: {}", e.getClass().getSimpleName());
		}
	}

	public void tick(OffsetDateTime now) {
		String upcoming = "SELECT e.id FROM events e LEFT JOIN event_follow_state s ON s.event_id = e.id"
				+ " WHERE e.status = 'published' AND e.start_date_time > now() AND coalesce(e.student_gated, false) = false";
		db.update("INSERT INTO event_follow_state(event_id) SELECT id FROM events WHERE status = 'published' AND start_date_time > now()"
				+ " ON CONFLICT DO NOTHING", FollowService.p());
		// On sale: the follower presale opening, or the scheduled big on-sale.
		for (UUID id : db.queryForList(upcoming + " AND s.onsale_sent_at IS NULL AND coalesce(s.follower_presale_at, e.onsale_at) <= now()"
				+ " AND coalesce(s.follower_presale_at, e.onsale_at) > now() - interval '6 hours'", FollowService.p(), UUID.class)) {
			fire(id, "onsale", "onsale_sent_at");
		}
		for (UUID id : db.queryForList(upcoming + " AND s.low_stock_sent_at IS NULL AND e.is_sold_out = false AND ("
				+ " SELECT sum(t.quantity_available)::float / nullif(sum(t.quantity_total), 0) FROM ticket_types t WHERE t.event_id = e.id AND t.is_active)"
				+ " < :share AND (SELECT sum(t.quantity_available) FROM ticket_types t WHERE t.event_id = e.id AND t.is_active) > 0",
				FollowService.p().addValue("share", FollowRules.LOW_STOCK_SHARE), UUID.class)) {
			fire(id, "low_stock", "low_stock_sent_at");
		}
		for (UUID id : db.queryForList(upcoming + " AND s.reminder_sent_at IS NULL AND e.start_date_time <= now() + interval '24 hours'",
				FollowService.p(), UUID.class)) {
			fire(id, "reminder", "reminder_sent_at");
		}
	}

	private void fire(UUID eventId, String alert, String column) {
		// Claim first so two servers never send the same batch.
		int claimed = db.update("UPDATE event_follow_state SET " + column + " = now() WHERE event_id = :e AND " + column + " IS NULL",
				FollowService.p().addValue("e", eventId));
		if (claimed == 0) return;
		Event e = events.findById(eventId).orElse(null);
		if (e != null) follows.fanOut(e, alert);
	}
}
