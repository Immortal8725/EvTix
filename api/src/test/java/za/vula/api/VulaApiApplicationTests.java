package za.vula.api;

import org.junit.jupiter.api.Test;
import za.vula.api.common.GrowthMath;
import za.vula.api.common.PhaseMath;
import za.vula.api.common.Util;
import za.vula.api.payments.PaymentRail;
import za.vula.api.payments.WebhookVerifier;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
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

	@Test
	void samroLevyAndCampus() {
		assertEquals(new BigDecimal("14.00"), PhaseMath.rightsLevy(true, new BigDecimal("350.00")));
		assertEquals(new BigDecimal("0.00"), PhaseMath.rightsLevy(false, new BigDecimal("350.00")));
		assertTrue(PhaseMath.acZa("thabo@students.wits.ac.za"));
		assertEquals("NFC-VLATHABO1", PhaseMath.nfcUid("VLATHABO1"));
	}

	@Test
	void cpaSlidingScale() {
		var start = OffsetDateTime.now().plusHours(72);
		var q = PhaseMath.cpaRefund(new BigDecimal("100.00"), start, OffsetDateTime.now());
		assertEquals("full_cash", q.get("band"));
		assertEquals(new BigDecimal("100.00"), q.get("cash"));
	}

	@Test
	void dynamicPriceBumpsHotShows() {
		assertEquals(new BigDecimal("402.50"), PhaseMath.suggestedPrice(new BigDecimal("350.00"), 90, 100, 3));
	}

	@Test
	void peachAndPaystackSignatures() {
		String body = "{\"id\":\"chk_1\",\"merchantTransactionId\":\"o1\"}";
		String peach = Util.hmacSha256("peach-secret", body);
		WebhookVerifier.peach("peach-secret", body, peach);
		WebhookVerifier.peach("peach-secret", body, "sha256=" + peach);
		WebhookVerifier.paystack("sk_test", body, Util.hmacSha512("sk_test", body));
		assertEquals(PaymentRail.PEACH, PaymentRail.of("capitec", "ZAR"));
		assertEquals(PaymentRail.PEACH, PaymentRail.of("voucher", "ZAR"));
		assertEquals(PaymentRail.PAYSTACK, PaymentRail.of("card", "NGN"));
		assertEquals(PaymentRail.MPESA, PaymentRail.of("mpesa", "KES"));
	}

	@Test
	void platformFeeCoversWhatsappAndHitsFourteenOnFlagshipGa() {
		assertEquals(new BigDecimal("0.14"), Util.platformFeeCoveringWhatsapp(BigDecimal.ZERO, 0, BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("0.14")));
		assertEquals(new BigDecimal("14.00"), Util.platformFee(new BigDecimal("350.00"), 1, new BigDecimal("0.03"), new BigDecimal("3.50")));
	}
}
