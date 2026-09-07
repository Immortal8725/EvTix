package za.vula.api;

import org.junit.jupiter.api.Test;
import za.vula.api.common.Util;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VulaApiApplicationTests {
	@Test
	void feeMath() {
		assertEquals(new BigDecimal("17.00"), Util.platformFee(new BigDecimal("500.00"), 1, new BigDecimal("0.03"), new BigDecimal("2.00")));
	}

	@Test
	void phoneNormalizes() {
		assertEquals("0821234567", Util.normalizePhone("+27821234567"));
		assertTrue(Util.bookingRef().startsWith("VLA"));
	}
}
