package za.vula.api.onsale;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.ops.OpsAlerts;
import za.vula.api.ops.TrafficFilter;
import za.vula.api.repo.*;
import za.vula.api.service.CatalogService;

/** Big on-sales: opens waiting rooms on time, forecasts hot events, pre-warms and scales ahead. */
@Service
public class OnSaleService {
	private static final Logger log = LoggerFactory.getLogger(OnSaleService.class);
	private final EventRepo events;
	private final CatalogService catalog;
	private final EventInterestRepo interest;
	private final WaitlistRepo waitlist;
	private final OrganizerFollowRepo follows;
	private final OrderRepo orders;
	private final TicketTypeRepo types;
	private final RenderScaler scaler;
	private final OpsAlerts alerts;
	private final TrafficFilter traffic;
	private final DropQueueRepo queue;

	public OnSaleService(EventRepo events, CatalogService catalog, EventInterestRepo interest, WaitlistRepo waitlist,
			OrganizerFollowRepo follows, OrderRepo orders, TicketTypeRepo types, RenderScaler scaler, OpsAlerts alerts,
			TrafficFilter traffic, DropQueueRepo queue) {
		this.events = events;
		this.catalog = catalog;
		this.interest = interest;
		this.waitlist = waitlist;
		this.follows = follows;
		this.orders = orders;
		this.types = types;
		this.scaler = scaler;
		this.alerts = alerts;
		this.traffic = traffic;
		this.queue = queue;
	}

	/** Organiser (own event) or admin marks a release as a big on-sale. */
	@Transactional
	public Map<String, Object> schedule(User user, UUID eventId, Map<String, Object> body) {
		Event e = catalog.owned(user, eventId);
		boolean on = body.get("bigOnsale") == null || Boolean.parseBoolean(body.get("bigOnsale").toString());
		if (!on) {
			e.setBigOnsale(false);
			e.setOnsaleAt(null);
			events.save(e);
			return view(e);
		}
		OffsetDateTime at;
		int minutes, rate;
		try {
			at = OffsetDateTime.parse(String.valueOf(body.get("onsaleAt")));
			minutes = Integer.parseInt(String.valueOf(body.getOrDefault("opensMinutesBefore", "20")));
			rate = Integer.parseInt(String.valueOf(body.getOrDefault("admitPerMinute", "300")));
		} catch (RuntimeException ex) {
			throw za.vula.api.common.ApiException.bad("Check the release time, minutes and rate");
		}
		OnSaleRules.validate(at, minutes, rate, OffsetDateTime.now());
		e.setBigOnsale(true);
		e.setOnsaleAt(at);
		e.setRoomOpensMinutes(minutes);
		e.setAdmitPerMinute(rate);
		e.setQueueEnabled(false); // opens automatically at onsaleAt - minutes
		e.setPrewarmedAt(null);
		e.setScaledUpAt(null);
		e.setScaledDownAt(null);
		events.save(e);
		return view(e);
	}

	public static Map<String, Object> view(Event e) {
		Map<String, Object> m = new HashMap<>();
		m.put("bigOnsale", e.isBigOnsale());
		m.put("onsaleAt", e.getOnsaleAt());
		m.put("roomOpensAt", e.getOnsaleAt() == null ? null : OnSaleRules.roomOpensAt(e.getOnsaleAt(), e.getRoomOpensMinutes()));
		m.put("admitPerMinute", e.getAdmitPerMinute());
		m.put("hotScore", e.getHotScore());
		m.put("hotFlaggedAt", e.getHotFlaggedAt());
		m.put("queueEnabled", e.isQueueEnabled());
		return m;
	}

	/** Every 15 s: open rooms on time, pre-warm and scale 30 min before, scale back down 2 h after. */
	@Scheduled(fixedDelay = 15_000, initialDelay = 20_000)
	@Transactional
	public void tick() {
		OffsetDateTime now = OffsetDateTime.now();
		for (Event e : events.findByBigOnsaleTrue()) {
			if (e.getOnsaleAt() == null) continue;
			if (!e.isQueueEnabled() && OnSaleRules.roomOpen(true, e.getOnsaleAt(), e.getRoomOpensMinutes(), now)
					&& now.isBefore(e.getOnsaleAt().plusHours(6))) {
				openRoom(e);
			}
			if (e.getPrewarmedAt() == null && !now.isBefore(e.getOnsaleAt().minusMinutes(30))) {
				prewarm(e);
				if (scaler.scaleTo(scaler.up)) e.setScaledUpAt(now);
				e.setPrewarmedAt(now);
				events.save(e);
			}
			if (e.getScaledUpAt() != null && e.getScaledDownAt() == null && now.isAfter(e.getOnsaleAt().plusHours(2))
					&& queue.countByEventIdAndStatus(e.getId(), "waiting") == 0) {
				if (scaler.scaleTo(scaler.down)) e.setScaledDownAt(now);
				events.save(e);
			}
		}
	}

	void openRoom(Event e) {
		e.setQueueEnabled(true);
		e.setQueueStartsAt(e.getOnsaleAt());
		e.setQueueBatchSeconds(OnSaleRules.BATCH_SECONDS);
		e.setQueueBatchSize(OnSaleRules.batchSize(e.getAdmitPerMinute()));
		events.save(e);
		log.info("onsale.room_open event={} release={}", e.getId(), e.getOnsaleAt());
	}

	/** Loads the event and listing paths once so the first wave hits warm JIT, warm caches and a warm pool. */
	void prewarm(Event e) {
		try {
			for (int i = 0; i < 20; i++) {
				catalog.eventView(e, false);
				catalog.published(e.getCity(), null, null, null, null, null, null);
				types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId());
			}
			log.info("onsale.prewarmed event={}", e.getId());
		} catch (RuntimeException ex) {
			log.warn("onsale.prewarm failed event={}: {}", e.getId(), ex.getMessage());
		}
	}

	public DemandForecast.Signals signals(Event e) {
		long wl = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).stream()
				.mapToLong(t -> waitlist.countByTicketTypeIdAndStatus(t.getId(), "waiting")).sum();
		return new DemandForecast.Signals(interest.countByEventId(e.getId()), wl, e.getPageViews(),
				follows.countByOrganizerId(e.getOrganizerId()), orders.pastBuyerIds(e.getOrganizerId()).size(),
				Math.max(1, e.getTotalCapacity()));
	}

	/** Every 5 minutes: store page views, score upcoming events, and switch on the waiting room for hot ones. */
	@Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
	@Transactional
	public void forecast() {
		traffic.drainViews().forEach((id, n) -> events.findById(id).ifPresent(ev -> {
			ev.setPageViews(ev.getPageViews() + n);
			events.save(ev);
		}));
		OffsetDateTime now = OffsetDateTime.now();
		for (Event e : events.findByStatusAndStartDateTimeAfter("published", now)) {
			if (e.isSoldOut()) continue;
			DemandForecast.Signals s = signals(e);
			double score = DemandForecast.score(s);
			e.setHotScore(BigDecimal.valueOf(score));
			if (DemandForecast.hot(s) && e.getHotFlaggedAt() == null) {
				e.setHotFlaggedAt(now);
				if (!e.isQueueEnabled()) {
					e.setBigOnsale(true);
					e.setAdmitPerMinute(DemandForecast.suggestedRate(s));
					if (e.getOnsaleAt() == null || e.getOnsaleAt().isBefore(now)) {
						e.setOnsaleAt(now);
						openRoom(e);
					}
				}
				alerts.raise("hot_event", "warn", score, DemandForecast.HOT, e.getId(), "“" + e.getTitle() + "” looks hot (score " + score
						+ ", about " + Math.round(DemandForecast.expectedRush(s)) + " people expected at once). Waiting room is on at "
						+ e.getAdmitPerMinute() + " a minute. Check the organiser is ready and consider scaling up.");
			}
			events.save(e);
		}
	}
}
