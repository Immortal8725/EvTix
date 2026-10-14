package za.vula.api.security;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class OtpDemoCodeTest {
	@Test
	void productionNeverUsesFixedCode() {
		for (String env : new String[] {null, "", "production", "prod", "PRODUCTION", "staging"}) {
			for (int i = 0; i < 50; i++) {
				String a = OtpPolicy.newCode(env, true);
				String b = OtpPolicy.newCode(env, false);
				assertEquals(6, a.length());
				// 50 draws all equal to 123456 by chance is impossible in practice
				if (i == 49) {
					assertFalse(allDemo(env, true), "production-like env '" + env + "' used the fixed code");
				}
				assertNotNull(b);
			}
		}
	}

	private static boolean allDemo(String env, boolean demo) {
		for (int i = 0; i < 50; i++) {
			if (!OtpPolicy.DEMO_CODE.equals(OtpPolicy.newCode(env, demo))) return false;
		}
		return true;
	}

	@Test
	void devWithoutDemoIsRandom() {
		assertFalse(allDemo("dev", false));
	}

	@Test
	void demoDevUsesFixedCode() {
		assertEquals("123456", OtpPolicy.newCode("dev", true));
	}
}
