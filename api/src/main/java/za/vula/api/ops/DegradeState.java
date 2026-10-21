package za.vula.api.ops;

import org.springframework.stereotype.Component;

/** Read-only mode. On when the database is slow or down (set by AlertMonitor), when forced by READ_ONLY=true, or by a super admin. */
@Component
public class DegradeState {
	private volatile boolean auto;
	private volatile boolean manual = "true".equalsIgnoreCase(System.getenv("READ_ONLY"));
	private volatile String reason = "";

	public boolean readOnly() {
		return auto || manual;
	}

	public void auto(boolean on, String why) {
		auto = on;
		if (on) reason = why;
	}

	public void manual(boolean on) {
		manual = on;
		if (on) reason = "maintenance";
	}

	public String reason() {
		return readOnly() ? reason : "";
	}

	public static final String MESSAGE = "Azantix is very busy right now, so buying is paused for a few minutes. "
			+ "Your tickets are safe and still scan at the gate. Please try again shortly.";

	/** Writes that keep working in read-only mode: sign-in, door scanning and payment-provider callbacks. */
	public static boolean allowedWrite(String path) {
		return path.startsWith("/api/v1/auth") || path.startsWith("/api/v1/scan") || path.startsWith("/api/v1/staff/login")
				|| path.startsWith("/webhooks") || path.startsWith("/api/v1/webhooks") || path.startsWith("/api/v1/super/ops");
	}
}
