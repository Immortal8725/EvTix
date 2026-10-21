package za.vula.api.ops;

import java.util.concurrent.atomic.AtomicLongArray;

/** Lock-free per-second counter over the last N seconds. Cheap enough for every request. */
public final class RateWindow {
	private final int seconds;
	private final AtomicLongArray counts, stamps;

	public RateWindow(int seconds) {
		this.seconds = seconds;
		counts = new AtomicLongArray(seconds);
		stamps = new AtomicLongArray(seconds);
	}

	public void hit(long nowMs) {
		long sec = nowMs / 1000;
		int i = (int) (sec % seconds);
		long old = stamps.get(i);
		if (old != sec && stamps.compareAndSet(i, old, sec)) counts.set(i, 0);
		counts.incrementAndGet(i);
	}

	public long count(long nowMs) {
		long sec = nowMs / 1000, total = 0;
		for (int i = 0; i < seconds; i++) if (sec - stamps.get(i) < seconds) total += counts.get(i);
		return total;
	}
}
