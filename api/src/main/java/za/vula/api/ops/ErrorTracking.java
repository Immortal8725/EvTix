package za.vula.api.ops;

import io.sentry.Sentry;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Sentry error tracking. Off unless SENTRY_DSN is set, so dev, tests and demo servers send nothing.
 * Personal data is not sent (sendDefaultPii=false); the GlobalExceptionHandler reports only unexpected 5xx errors.
 */
@Component
public class ErrorTracking {
	private static final Logger log = LoggerFactory.getLogger(ErrorTracking.class);
	private static volatile boolean on;

	public ErrorTracking() {
		String dsn = System.getenv("SENTRY_DSN");
		if (dsn == null || dsn.isBlank()) {
			return;
		}
		Sentry.init(o -> {
			o.setDsn(dsn.trim());
			o.setEnvironment(envOr("VULA_ENV", "production"));
			o.setRelease(envOr("SENTRY_RELEASE", envOr("RENDER_GIT_COMMIT", null)));
			o.setSendDefaultPii(false);
			o.setTracesSampleRate(0.0);
		});
		on = true;
		log.info("Error tracking on (Sentry)");
	}

	public static boolean enabled() {
		return on;
	}

	/** Report an unexpected server error. Never throws. */
	public static void capture(Throwable t) {
		if (!on || t == null) {
			return;
		}
		try {
			Sentry.captureException(t);
		} catch (Exception ignored) {
			// error tracking must never break a request
		}
	}

	private static String envOr(String k, String d) {
		String v = System.getenv(k);
		return v == null || v.isBlank() ? d : v;
	}

	@PreDestroy
	void close() {
		if (on) {
			Sentry.close();
		}
	}
}
