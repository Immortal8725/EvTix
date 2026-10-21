package za.vula.api.ops;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import za.vula.api.domain.Event;
import za.vula.api.repo.EventRepo;

/**
 * Automatic waiting room. When checkout attempts for one event pass {@link #THRESHOLD} in 10 seconds, the drop queue
 * switches on so that buyers are let through in fair batches instead of hammering checkout. The organiser can switch it
 * off again on the House page.
 */
@Component
public class SurgeGuard {
	/** Checkout attempts per event per 10 s before the queue opens. Override with SURGE_THRESHOLD (0 = never). */
	public static final int THRESHOLD = parse(System.getenv("SURGE_THRESHOLD"), 120);

	static int parse(String v, int dflt) {
		try {
			return v == null || v.isBlank() ? dflt : Integer.parseInt(v.trim());
		} catch (NumberFormatException e) {
			return dflt;
		}
	}
	public static final long WINDOW_MS = 10_000;
	private final Map<UUID, SurgeMath> windows = new ConcurrentHashMap<>();
	private final EventRepo events;
	private final MeterRegistry meters;

	public SurgeGuard(EventRepo events, MeterRegistry meters) {
		this.events = events;
		this.meters = meters;
	}

	/** Returns true when this attempt switched the queue on. */
	public void guard(UUID eventId) {
		Event event = events.findById(eventId).orElse(null);
		if (event != null && attempt(event)) {
			throw za.vula.api.common.ApiException.forbidden(
					"Lots of people are buying right now, so a fair queue has opened. Join the drop queue to get your turn.");
		}
	}

	public boolean attempt(Event event) {
		int n = windows.computeIfAbsent(event.getId(), k -> new SurgeMath(WINDOW_MS)).hit(System.currentTimeMillis());
		if (THRESHOLD <= 0 || n < THRESHOLD || event.isQueueEnabled()) return false;
		event.setQueueEnabled(true);
		event.setQueueStartsAt(OffsetDateTime.now());
		event.setQueueBatchSize(SurgeMath.batchFor(n));
		event.setQueueBatchSeconds(30);
		events.save(event);
		meters.counter("azantix.queue.auto_enabled").increment();
		return true;
	}

	public int recent(UUID eventId) {
		SurgeMath m = windows.get(eventId);
		return m == null ? 0 : m.count(System.currentTimeMillis());
	}

	public Map<UUID, SurgeMath> windows() {
		return windows;
	}
}
