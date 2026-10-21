package za.vula.api.ops;

import java.util.ArrayDeque;
import java.util.Deque;

/** Sliding-window counter used to spot a ticket rush. Pure and thread-safe per instance. */
public final class SurgeMath {
	private final Deque<Long> hits = new ArrayDeque<>();
	private final long windowMs;

	public SurgeMath(long windowMs) {
		this.windowMs = windowMs;
	}

	/** Records one checkout attempt at {@code nowMs} and returns attempts in the window. */
	public synchronized int hit(long nowMs) {
		hits.addLast(nowMs);
		while (!hits.isEmpty() && hits.peekFirst() <= nowMs - windowMs) hits.pollFirst();
		return hits.size();
	}

	public synchronized int count(long nowMs) {
		while (!hits.isEmpty() && hits.peekFirst() <= nowMs - windowMs) hits.pollFirst();
		return hits.size();
	}

	/** Batch sized so the queue lets through roughly what checkout can serve: at least 10, at most 500. */
	public static int batchFor(int attemptsPerWindow) {
		return Math.max(10, Math.min(500, attemptsPerWindow / 2));
	}
}
