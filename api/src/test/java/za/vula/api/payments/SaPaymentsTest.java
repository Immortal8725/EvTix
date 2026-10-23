package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SaPaymentsTest {
	final OzowPay.Config cfg = new OzowPay.Config("TSTSTE0001", "priv-key-123", "api-key", true);

	@Test
	void southAfricaOffersBankPaymentsFirst() {
		List<String> za = PaymentRails.forCountry("ZA");
		assertEquals("capitec", za.get(0));
		assertTrue(za.indexOf("eft") < za.indexOf("card"));
		List<Map<String, Object>> d = PaymentRails.describe("ZA");
		assertEquals(Boolean.TRUE, d.get(0).get("recommended"));
		assertEquals("bank", d.get(0).get("kind"));
		assertEquals("CAPITECPAY", PaymentRails.peachBrand("capitec"));
		assertEquals("PAYSHAP", PaymentRails.peachBrand("payshap"));
		assertTrue(PaymentRails.allows("payshap", "ZA"), "PayShap is on by default; PAYSHAP_ENABLED=false switches it off");
	}

	@Test
	void ozowRequestHashIsSha512OfLowercasedFieldsAndKey() {
		Map<String, String> f = OzowPay.request(cfg, "OZ123", "AZANTIX ab12cd34", new BigDecimal("362.5"), "https://w/c", "https://w/e",
				"https://w/s", "https://a/n");
		assertEquals("362.50", f.get("Amount"));
		String concat = "TSTSTE0001ZAZAR362.50OZ123AZANTIX ab12cd34https://w/chttps://w/ehttps://w/shttps://a/ntrue" + "priv-key-123";
		assertEquals(OzowPay.sha512Lower(concat), f.get("HashCheck"));
		assertEquals(128, f.get("HashCheck").length());
		assertTrue(OzowPay.checkoutUrl(f).startsWith("https://pay.ozow.com/?SiteCode=TSTSTE0001&"));
	}

	@Test
	void ozowNotifyIsOnlyTrustedWithTheRightHash() {
		Map<String, String> n = new HashMap<>(Map.of("SiteCode", "TSTSTE0001", "TransactionId", "t-1", "TransactionReference", "OZ123",
				"Amount", "362.50", "Status", "Complete", "CurrencyCode", "ZAR", "IsTest", "true", "StatusMessage", "ok"));
		String concat = "TSTSTE0001t-1OZ123362.50CompleteZARtrueok" + "priv-key-123";
		n.put("Hash", OzowPay.sha512Lower(concat));
		assertTrue(OzowPay.verifyNotify(cfg, n));
		assertTrue(OzowPay.paid(n));
		n.put("Amount", "1.00");
		assertFalse(OzowPay.verifyNotify(cfg, n), "edited amount");
		assertFalse(OzowPay.verifyNotify(new OzowPay.Config(null, null, null, true), n), "not configured");
	}
}
