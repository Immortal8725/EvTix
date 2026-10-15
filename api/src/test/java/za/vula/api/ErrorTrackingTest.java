package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.ops.ErrorTracking;

class ErrorTrackingTest {
	@Test
	void offWithoutDsnAndCaptureIsSafe() {
		if (System.getenv("SENTRY_DSN") == null) {
			new ErrorTracking();
			assertFalse(ErrorTracking.enabled());
		}
		assertDoesNotThrow(() -> ErrorTracking.capture(new RuntimeException("x")));
		assertDoesNotThrow(() -> ErrorTracking.capture(null));
	}
}
