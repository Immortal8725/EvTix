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
			throw ApiException.bad("This event is not using a drop queue");
		}
		release(event);
		DropQueueEntry row = entries.findByEventIdAndUserId(event.getId(), user.getId()).orElse(null);
		if (row == null) {
			row = new DropQueueEntry();
			row.setEventId(event.getId());
			row.setUserId(user.getId());
			row.setPosition(entries.maxPosition(event.getId()) + 1);
			row.setStatus("waiting");
			row.setJoinedAt(OffsetDateTime.now());
			row = entries.save(row);
		} else if ("expired".equals(row.getStatus()) || "left".equals(row.getStatus())) {
			row.setStatus("waiting");
			row.setPosition(entries.maxPosition(event.getId()) + 1);
			row.setJoinedAt(OffsetDateTime.now());
			row.setAdmittedAt(null);
			row.setAdmitExpiresAt(null);
			entries.save(row);
		}
		release(event);
		return publicView(events.findById(event.getId()).orElse(event), user.getId());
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

	@Transactional
	public void release(Event event) {
		if (event == null || !event.isQueueEnabled() || event.getQueueStartsAt() == null) {
			return;
		}
		OffsetDateTime now = OffsetDateTime.now();
		List<DropQueueEntry> rows = entries.findByEventIdOrderByPositionAsc(event.getId());
		int already = 0;
		List<DropQueue.Person> waiting = new ArrayList<>();
		for (DropQueueEntry row : rows) {
			if ("admitted".equals(row.getStatus()) && row.getAdmitExpiresAt() != null && row.getAdmitExpiresAt().isBefore(now)) {
				row.setStatus("expired");
				entries.save(row);
			}
			if ("admitted".equals(row.getStatus())) {
				already++;
			} else if ("waiting".equals(row.getStatus())) {
				waiting.add(new DropQueue.Person(row.getUserId().toString(), row.getPosition(), row.getStatus()));
			}
		}
		int due = DropQueue.batchesDue(event.getQueueStartsAt(), now, event.getQueueBatchSeconds());
		List<String> admit = DropQueue.admit(waiting, event.getQueueBatchSize(), due, already);
		if (admit.isEmpty()) {
			return;
		}
		int hold = Math.max(props.platform().holdSeconds(), event.getQueueBatchSeconds());
		for (DropQueueEntry row : rows) {
			if (admit.contains(row.getUserId().toString()) && "waiting".equals(row.getStatus())) {
				row.setStatus("admitted");
				row.setAdmittedAt(now);
				row.setAdmitExpiresAt(now.plusSeconds(hold));
				entries.save(row);
			}
		}
	}

	private Map<String, Object> publicView(Event event, UUID userId) {
		Map<String, Object> m = new HashMap<>();
		m.put("enabled", event.isQueueEnabled());
		m.put("startsAt", event.getQueueStartsAt());
		m.put("batchSize", event.getQueueBatchSize());
		m.put("batchSeconds", event.getQueueBatchSeconds());
		m.put("joined", false);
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
		int ahead = 0;
		for (DropQueueEntry row : entries.findByEventIdOrderByPositionAsc(event.getId())) {
			if ("waiting".equals(row.getStatus()) && row.getPosition() < mine.getPosition()) {
				ahead++;
			}
		}
		m.put("joined", true);
		m.put("position", mine.getPosition());
		m.put("ahead", ahead);
		m.put("status", mine.getStatus());
		m.put("admitted", "admitted".equals(mine.getStatus()));
		m.put("admitExpiresAt", mine.getAdmitExpiresAt());
		return m;
	}
}
