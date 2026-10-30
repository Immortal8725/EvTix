package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.Util;

class AltPayTest {
	@Test
	void methodsAreShownOnlyWhenTheirKeysAreSet() {
		List<String> all = List.of("capitec", "payshap", "eft", "card", "snapscan", "voucher", "cash", "bnpl");
		BigDecimal big = new BigDecimal("500");
		assertEquals(List.of(), PaymentRails.visible(all, false, false, false, false, big), "nothing configured, nothing shown");
		assertEquals(List.of("eft"), PaymentRails.visible(all, false, true, false, false, big), "Ozow alone gives EFT");
		assertEquals(List.of("capitec", "payshap", "eft", "card", "snapscan", "voucher"), PaymentRails.visible(all, true, false, false, false, big));
		assertEquals(List.of("cash", "bnpl"), PaymentRails.visible(all, false, false, true, true, big));
		assertEquals(List.of("cash"), PaymentRails.visible(all, false, false, true, true, new BigDecimal("150")), "BNPL needs R300+");
	}

	@Test
	void cashAndBnplJoinTheListOnlyWhenConfigured() {
		List<String> base = List.of("capitec", "eft");
		assertSame(base, PaymentRails.withAlt(base, false, false));
		assertEquals(List.of("capitec", "eft", "cash", "bnpl"), PaymentRails.withAlt(base, true, true));
		assertFalse(PaymentRails.forCountry("ZA").contains("cash"), "no keys in the test env");
	}

	@Test
	void configNeedsUrlKeyAndWebhookSecret() {
		Map<String, String> half = Map.of("BNPL_API_URL", "https://x", "BNPL_API_KEY", "k");
		assertFalse(AltPay.bnplConfigured(half::get));
		Map<String, String> full = Map.of("BNPL_API_URL", "https://x", "BNPL_API_KEY", "k", "BNPL_WEBHOOK_SECRET", "s");
		assertTrue(AltPay.bnplConfigured(full::get));
		assertFalse(AltPay.cashConfigured(full::get));
	}

	@Test
	void railsAndLabels() {
		assertEquals(PaymentRail.CASH, PaymentRail.of("cash", "ZAR"));
		assertEquals(PaymentRail.BNPL, PaymentRail.of("bnpl", "ZAR"));
		assertEquals("Cash at a shop", PaymentRails.label("cash"));
		assertTrue(PaymentRails.note("bnpl").contains("R300"));
	}

	@Test
	void webhooksMustBeSigned() {
		String body = "{\"reference\":\"CASH1\",\"status\":\"paid\"}";
		String sig = Util.hmacSha512("sec", body);
		assertDoesNotThrow(() -> AltPay.verify("sec", body, sig));
		assertThrows(RuntimeException.class, () -> AltPay.verify("sec", body, "bad"));
		assertThrows(RuntimeException.class, () -> AltPay.verify(null, body, sig));
		assertThrows(RuntimeException.class, () -> AltPay.verify("sec", body, null));
	}

	@Test
	void mocksGiveAReferenceAndNoMoneyMoves() {
		UUID id = UUID.randomUUID();
		var v = new AltPay.MockCash().create(id, new BigDecimal("120"), null);
		assertTrue(v.reference().startsWith("CASH"));
		assertTrue(v.instructions().startsWith("Test mode"));
		var b = new AltPay.MockBnpl().start(id, new BigDecimal("600"), "https://azantix.co.za/orders/1", "x");
		assertEquals(4, b.instalments());
		assertNull(AltPay.cash(false), "no keys and not demo -> not offered");
	}
}
