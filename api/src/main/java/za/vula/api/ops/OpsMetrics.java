package za.vula.api.ops;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

/** Business metrics: orders, checkout conflicts (sold out / held), checkout latency, scans. */
@Component
public class OpsMetrics {
	private final MeterRegistry meters;
	private final Timer checkout;

	public OpsMetrics(MeterRegistry meters) {
		this.meters = meters;
		this.checkout = Timer.builder("azantix.checkout.latency").publishPercentiles(0.5, 0.95, 0.99).register(meters);
	}

	public <T> T timeCheckout(Supplier<T> work) {
		try {
			T out = checkout.record(work);
			meters.counter("azantix.orders.created").increment();
			return out;
		} catch (za.vula.api.common.ApiException e) {
			meters.counter("azantix.checkout.refused", "reason", reason(e.getMessage())).increment();
			throw e;
		}
	}

	static String reason(String msg) {
		if (msg == null) return "other";
		String m = msg.toLowerCase();
		if (m.contains("queue")) return "queue";
		if (m.contains("waiting list")) return "waitlist_hold";
		if (m.contains("left") || m.contains("sold out")) return "sold_out";
		return "other";
	}

	public void count(String name) {
		meters.counter(name).increment();
	}

	public double total(String name) {
		var c = meters.find(name).counters();
		return c.stream().mapToDouble(x -> x.count()).sum();
	}

	public Timer checkoutTimer() {
		return checkout;
	}
}
