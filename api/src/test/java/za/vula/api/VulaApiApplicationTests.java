package za.vula.api;

import org.junit.jupiter.api.Test;
import za.vula.api.common.GrowthMath;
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

	@Test
	void promoPercentAndFixed() {
		assertEquals(new BigDecimal("70.00"), GrowthMath.discount("percent", new BigDecimal("20"), new BigDecimal("350.00")));
		assertEquals(new BigDecimal("50.00"), GrowthMath.discount("fixed", new BigDecimal("50"), new BigDecimal("350.00")));
		assertEquals(new BigDecimal("40.00"), GrowthMath.discount("fixed", new BigDecimal("50"), new BigDecimal("40.00")));
	}

	@Test
	void resaleCapIsTenPercent() {
		assertEquals(new BigDecimal("385.00"), GrowthMath.maxAsk(new BigDecimal("350.00"), new BigDecimal("1.10")));
	}

	@Test
	void referralCodeFromName() {
		assertEquals("THABO2222", GrowthMath.referralCode("Thabo", "0822222222"));
	}
}
