package za.vula.api.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.security.OtpDelivery.Mode;

class OtpDeliveryTest {
	private static final String SID = "VA0000000000000000000000000000test";

	@Test
	void demoDevModeNeverUsesTwilio() {
		assertEquals(Mode.DEMO, OtpDelivery.mode("development", true, true, SID));
		assertEquals(Mode.DEMO, OtpDelivery.mode("test", true, false, null));
	}

	@Test
	void demoFlagIsIgnoredInProduction() {
		assertEquals(Mode.VERIFY, OtpDelivery.mode("production", true, true, SID));
		assertEquals(Mode.VERIFY, OtpDelivery.mode(null, true, true, SID));
	}

	@Test
	void verifyOnlyWithSidAndCredentials() {
		assertEquals(Mode.VERIFY, OtpDelivery.mode("production", false, true, SID));
		assertEquals(Mode.MESSAGES, OtpDelivery.mode("production", false, true, ""));
		assertEquals(Mode.MESSAGES, OtpDelivery.mode("production", false, true, null));
		assertEquals(Mode.WITHHELD, OtpDelivery.mode("production", false, false, SID));
	}

	@Test
	void smsIsTriedFirst() {
		List<String> tried = new ArrayList<>();
		String used = OtpDelivery.sendInOrder(c -> { tried.add(c); return true; });
		assertEquals("sms", used);
		assertEquals(List.of("sms"), tried);
	}

	@Test
	void fallsBackToWhatsAppWhenSmsFails() {
		List<String> tried = new ArrayList<>();
		String used = OtpDelivery.sendInOrder(c -> {
			tried.add(c);
			if (c.equals("sms")) throw new RuntimeException("21608");
			return true;
		});
		assertEquals("whatsapp", used);
		assertEquals(List.of("sms", "whatsapp"), tried);
	}

	@Test
	void nullWhenEveryChannelFails() {
		assertNull(OtpDelivery.sendInOrder(c -> { throw new RuntimeException("down"); }));
		assertNull(OtpDelivery.sendInOrder(c -> false));
	}

	@Test
	void verifyMarkerNeverMatchesARealCode() {
		var enc = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
		assertEquals(false, OtpPolicy.matches(enc, OtpDelivery.VERIFY_MARKER, enc.encode("123456")));
	}
}
