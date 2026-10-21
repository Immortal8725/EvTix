package za.vula.api.service;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.DropQueueEntry;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.organiser.DropQueue;
import za.vula.api.repo.DropQueueRepo;
import za.vula.api.repo.EventRepo;

@Service
public class QueueService {
	private final DropQueueRepo entries;
	private final EventRepo events;
	private final VulaProperties props;

	public QueueService(DropQueueRepo entries, EventRepo events, VulaProperties props) {
		this.entries = entries;
		this.events = events;
		this.props = props;
	}

	@Transactional
	public Map<String, Object> save(Event event, boolean enabled, OffsetDateTime startsAt, int batchSize, int batchSeconds) {
		if (enabled && startsAt == null) {
			throw ApiException.bad("Set a queue start time");
		}
		if (batchSize < 1 || batchSize > 500) {
			throw ApiException.bad("Batch size must be between 1 and 500");
		}
		if (batchSeconds < 10 || batchSeconds > 3600) {
			throw ApiException.bad("Batch interval must be between 10 seconds and 1 hour");
		}
		event.setQueueEnabled(enabled);
		event.setQueueStartsAt(startsAt);
		event.setQueueBatchSize(batchSize);
		event.setQueueBatchSeconds(batchSeconds);
		events.save(event);
		return publicView(event, null);
	}

	@Transactional
	public Map<String, Object> join(User user, Event event) {
		if (!event.isQueueEnabled()) {
			throw ApiException.bad(event.isBigOnsale() && event.getOnsaleAt() != null
					? "The waiting room opens " + event.getRoomOpensMinutes() + " minutes before the release"
					: "This event is not using a drop queue");
		}
		release(event);
		OffsetDateTime now = OffsetDateTime.now();
		boolean early = event.isBigOnsale() && za.vula.api.onsale.OnSaleRules.early(event.getOnsaleAt(), now);
		DropQueueEntry row = entries.findByEventIdAndUserId(event.getId(), user.getId()).orElse(null);
		if (row == null || "expired".equals(row.getStatus()) || "left".equals(row.getStatus())) {
			if (row == null) {
				row = new DropQueueEntry();
				row.setEventId(event.getId());
				row.setUserId(user.getId());
			}
			row.setPosition(nextPosition(event, early));
			row.setEarly(early);
			row.setStatus("waiting");
			row.setJoinedAt(now);
			row.setAdmittedAt(null);
			row.setAdmitExpiresAt(null);
			row = entries.save(row);
		}
		release(event);
		return publicView(events.findById(event.getId()).orElse(event), user.getId());
	}

	private int nextPosition(Event event, boolean early) {
		if (!event.isBigOnsale()) return entries.maxPosition(event.getId()) + 1;
		return early ? za.vula.api.onsale.OnSaleRules.earlyPosition()
				: za.vula.api.onsale.OnSaleRules.latePosition(entries.maxPosition(event.getId()));
	}

	@Transactional
	public Map<String, Object> status(Event event, UUID userId) {
		if (event.isQueueEnabled()) {
			release(event);
		}
		return publicView(event, userId);
	}

	@Transactional
	public void requireAdmitted(User user, Event event) {
		if (event == null || !event.isQueueEnabled()) {
			return;
		}
		release(event);
		DropQueueEntry row = entries.findByEventIdAndUserId(event.getId(), user.getId())
				.orElseThrow(() -> ApiException.forbidden("Join the drop queue before checkout"));
		if (row.getAdmitExpiresAt() != null && "admitted".equals(row.getStatus())
				&& row.getAdmitExpiresAt().isBefore(OffsetDateTime.now())) {
			row.setStatus("expired");
			entries.save(row);
		}
		if (!DropQueue.canCheckout(true, row.getStatus())) {
			throw ApiException.forbidden("You’re still in the queue. Checkout opens when your batch is called.");
		}
	}

	/** Lets the next batch in. Uses counts and one page of rows, so it stays cheap with 100 000 people waiting. */
	@Transactional
	public void release(Event event) {
		if (event == null || !event.isQueueEnabled() || event.getQueueStartsAt() == null) {
			return;
		}
		OffsetDateTime now = OffsetDateTime.now();
		int due = DropQueue.batchesDue(event.getQueueStartsAt(), now, event.getQueueBatchSeconds());
		if (due == 0) return;
		if (event.isBigOnsale() && !claimBatch(event.getId(), due)) {
			// A big on-sale admits one batch per interval, at a steady rate, whoever is polling.
			return;
		}
		entries.expireAdmitted(event.getId(), now);
		int already = (int) entries.countByEventIdAndStatus(event.getId(), "admitted");
		int room = event.isBigOnsale() ? Math.max(1, event.getQueueBatchSize())
				: Math.max(0, due * Math.max(1, event.getQueueBatchSize()) - already);
		if (room == 0) return;
		List<DropQueueEntry> next = entries.findByEventIdAndStatusOrderByPositionAsc(event.getId(), "waiting",
				org.springframework.data.domain.PageRequest.of(0, room));
		if (next.isEmpty()) return;
		int hold = Math.max(props.platform().holdSeconds(), event.getQueueBatchSeconds());
		entries.admitIds(next.stream().map(DropQueueEntry::getId).toList(), now, now.plusSeconds(hold));
	}

	private final java.util.concurrent.ConcurrentHashMap<UUID, Integer> lastBatch = new java.util.concurrent.ConcurrentHashMap<>();

	/** True for exactly one caller per batch number. */
	boolean claimBatch(UUID eventId, int due) {
		boolean[] won = {false};
		lastBatch.compute(eventId, (k, prev) -> {
			if (prev == null || prev < due) {
				won[0] = true;
				return due;
			}
			return prev;
		});
		return won[0];
	}

	private Map<String, Object> publicView(Event event, UUID userId) {
		Map<String, Object> m = new HashMap<>();
		m.put("enabled", event.isQueueEnabled());
		m.put("startsAt", event.getQueueStartsAt());
		m.put("batchSize", event.getQueueBatchSize());
		m.put("batchSeconds", event.getQueueBatchSeconds());
		m.put("joined", false);
		m.put("bigOnsale", event.isBigOnsale());
		m.put("onsaleAt", event.getOnsaleAt());
		m.put("admitPerMinute", event.getAdmitPerMinute());
		m.put("waiting", event.isQueueEnabled() ? entries.countByEventIdAndStatus(event.getId(), "waiting") : 0);
		m.put("admitted", false);
		m.put("status", event.isQueueEnabled() ? "closed" : "off");
		if (!event.isQueueEnabled() || userId == null) {
			return m;
		}
		DropQueueEntry mine = entries.findByEventIdAndUserId(event.getId(), userId).orElse(null);
		if (mine == null) {
			m.put("status", "open");
			return m;
		}
		long ahead = "waiting".equals(mine.getStatus()) ? entries.countAhead(event.getId(), mine.getPosition()) : 0;
		int perMinute = event.isBigOnsale() ? event.getAdmitPerMinute()
				: Math.max(1, event.getQueueBatchSize() * 60 / Math.max(1, event.getQueueBatchSeconds()));
		m.put("joined", true);
		// Show the human place in line, not the internal lottery number.
		m.put("position", ahead + 1);
		m.put("ahead", ahead);
		m.put("early", mine.isEarly());
		long eta = za.vula.api.onsale.OnSaleRules.etaSeconds(ahead, perMinute);
		if (event.isBigOnsale() && event.getOnsaleAt() != null && OffsetDateTime.now().isBefore(event.getOnsaleAt())) {
			eta += java.time.Duration.between(OffsetDateTime.now(), event.getOnsaleAt()).getSeconds();
		}
		m.put("etaSeconds", eta);
		m.put("status", mine.getStatus());
		m.put("admitted", "admitted".equals(mine.getStatus()));
		m.put("admitExpiresAt", mine.getAdmitExpiresAt());
		return m;
	}
}
