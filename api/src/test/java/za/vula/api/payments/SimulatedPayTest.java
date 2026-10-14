package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;

class SimulatedPayTest {
	private static VulaProperties props(String env, boolean demo, VulaProperties.Payments pay) {
		return new VulaProperties(demo, null, null, null, null, null, pay, null, null, null, null, null, null, env);
	}

	private static VulaProperties.Payments peach(boolean live) {
		return new VulaProperties.Payments(live ? "entity" : null, live ? "bearer" : null, "whsec", null,
				null, null, null, null, null, null, null, null);
	}

	@Test
	void productionNeverSimulates() {
		for (String env : new String[] {null, "", "production", "prod", "PRODUCTION", "staging", "live"}) {
			assertFalse(SimulatedPay.enabled(env, true), "env " + env);
			assertFalse(SimulatedPay.active(props(env, true, null)), "env " + env);
			assertFalse(SimulatedPay.active(props(env, true, peach(false))), "env " + env);
		}
	}

	@Test
	void devWithoutDemoNeverSimulates() {
		for (String env : new String[] {"dev", "development", "local", "test"}) {
			assertFalse(SimulatedPay.active(props(env, false, null)));
		}
	}

	@Test
	void demoDevSimulatesOnlyWithoutRealPeachKeys() {
		assertTrue(SimulatedPay.active(props("dev", true, null)));
		assertTrue(SimulatedPay.active(props("test", true, peach(false))));
		assertFalse(SimulatedPay.active(props("dev", true, peach(true))));
	}

	@Test
	void refsAreRandomAndPrefixed() {
		String a = SimulatedPay.newRef();
		String b = SimulatedPay.newRef();
		assertTrue(a.startsWith(SimulatedPay.REF_PREFIX));
		assertNotEquals(a, b);
	}

	@Test
	void simulatedWebhookUsesRealSignatureCheck() {
		String raw = "{\"id\":\"sim_x\",\"result\":{\"code\":\"000.100.110\"}}";
		String sig = Util.hmacSha256(SimulatedPay.bootSecret(), raw);
		assertDoesNotThrow(() -> WebhookVerifier.peach(SimulatedPay.bootSecret(), raw, sig));
		assertThrows(RuntimeException.class, () -> WebhookVerifier.peach(SimulatedPay.bootSecret(), raw, "bad"));
	}
}
