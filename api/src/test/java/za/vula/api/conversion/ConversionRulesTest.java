package za.vula.api.conversion;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;
import za.vula.api.payments.PaymentRails;

class ConversionRulesTest {
	private final OffsetDateTime exp = OffsetDateTime.parse("2026-10-29T18:00:00Z");

	@Test
	void remindsOnceAfterTheWaitAndOnlyWhenOptedIn() {
		assertFalse(ConversionRules.due("expired", true, null, exp, false, true, exp.plusMinutes(5)));
		assertTrue(ConversionRules.due("expired", true, null, exp, false, true, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("expired", false, null, exp, false, true, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("expired", true, exp, exp, false, true, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("expired", true, null, exp, true, true, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("paid", true, null, exp, false, true, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("expired", true, null, exp, false, false, exp.plusMinutes(25)));
		assertFalse(ConversionRules.due("expired", true, null, exp, false, true, exp.plusHours(25)));
	}

	@Test
	void channelsAndStop() {
		assertEquals("whatsapp", ConversionRules.channel(" WhatsApp "));
		assertThrows(IllegalArgumentException.class, () -> ConversionRules.channel("fax"));
		assertTrue(ConversionRules.message("Jazz", "https://x/e").contains("Reply STOP"));
	}

	@Test
	void pixelIdsAreValidated() {
		assertEquals("123456789012", ConversionRules.metaPixel("123456789012"));
		assertNull(ConversionRules.metaPixel(" "));
		assertThrows(IllegalArgumentException.class, () -> ConversionRules.metaPixel("<script>"));
		assertEquals("G-ABC1234", ConversionRules.googleTag("g-abc1234"));
		assertThrows(IllegalArgumentException.class, () -> ConversionRules.googleTag("UA-1\"onload"));
	}

	@Test
	void walletsGoThroughPeach() {
		assertEquals("APPLEPAY", PaymentRails.peachBrand("applepay"));
		assertEquals("GOOGLEPAY", PaymentRails.peachBrand("googlepay"));
	}
}
