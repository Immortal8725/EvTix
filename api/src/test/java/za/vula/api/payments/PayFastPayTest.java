package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PayFastPayTest {
	// PayFast's public sandbox test merchant, not a real account.
	static final PayFastPay.Config SANDBOX = new PayFastPay.Config("10000100", "46f0cd694581a", "jt7NOE43FZPn", true);

	@Test
	void signatureMatchesPhpStyleEncoding() {
		Map<String, String> f = new LinkedHashMap<>();
		f.put("merchant_id", "10000100");
		f.put("merchant_key", "46f0cd694581a");
		f.put("return_url", "https://azantix.co.za/orders/1");
		f.put("cancel_url", "");
		f.put("m_payment_id", "PF1");
		f.put("amount", "150.00");
		f.put("item_name", "AZANTIX ab12 Jazz & Co");
		assertEquals("bd95d2500330457ba597825e4159b90f", PayFastPay.signature(f, "jt7NOE43FZPn"));
		assertEquals("%2A+a", PayFastPay.encode("* a"));
	}

	@Test
	void checkoutIsSignedAndPointsAtSandbox() {
		Map<String, String> f = PayFastPay.checkout(SANDBOX, "PFABC", new BigDecimal("99.5"), "AZANTIX x", "https://w/r",
				"https://w/c", "https://a/n", null, null);
		assertEquals("99.50", f.get("amount"));
		assertFalse(f.containsKey("email_address"));
		assertEquals(PayFastPay.signature(f, SANDBOX.passphrase()), f.get("signature"));
		assertTrue(PayFastPay.checkoutUrl(SANDBOX, f).startsWith("https://sandbox.payfast.co.za/eng/process?merchant_id=10000100"));
		assertTrue(new PayFastPay.Config("1", "k", null, false).host().equals("www.payfast.co.za"));
	}

	private static String itnBody(String amount, String status, boolean tamper) {
		Map<String, String> f = new LinkedHashMap<>();
		f.put("m_payment_id", "PFABC");
		f.put("pf_payment_id", "1089250");
		f.put("payment_status", status);
		f.put("item_name", "AZANTIX x");
		f.put("item_description", "");
		f.put("amount_gross", amount);
		f.put("merchant_id", "10000100");
		String base = PayFastPay.itnParamString(f) + "&passphrase=jt7NOE43FZPn";
		String sig = PayFastPay.md5(base);
		String body = PayFastPay.itnParamString(f) + "&signature=" + sig;
		return tamper ? body.replace("amount_gross=" + amount, "amount_gross=1.00") : body;
	}

	@Test
	void itnSignatureAmountAndMerchantChecks() {
		Map<String, String> ok = PayFastPay.parseForm(itnBody("150.00", "COMPLETE", false));
		assertTrue(PayFastPay.validSignature(SANDBOX, ok));
		assertTrue(PayFastPay.validMerchant(SANDBOX, ok));
		assertTrue(PayFastPay.validAmount(new BigDecimal("150"), ok));
		assertFalse(PayFastPay.validAmount(new BigDecimal("150.02"), ok));
		assertTrue(PayFastPay.complete(ok));
		assertEquals("AZANTIX x", ok.get("item_name"));
		Map<String, String> bad = PayFastPay.parseForm(itnBody("150.00", "COMPLETE", true));
		assertFalse(PayFastPay.validSignature(SANDBOX, bad));
		assertFalse(PayFastPay.validSignature(new PayFastPay.Config("10000100", "k", "other", true), ok));
		assertFalse(PayFastPay.validMerchant(new PayFastPay.Config("999", "k", null, true), ok));
	}

	@Test
	void sourceIpRanges() {
		for (String ip : List.of("197.97.145.144", "197.97.145.159", "41.74.179.200", "102.216.36.5", "102.216.36.140", "144.126.193.139")) {
			assertTrue(PayFastPay.validSource(ip), ip);
		}
		for (String ip : List.of("197.97.145.160", "41.74.179.224", "144.126.193.140", "8.8.8.8", "", "::1", "nonsense")) {
			assertFalse(PayFastPay.validSource(ip), ip);
		}
	}

	@Test
	void refundHelpers() {
		assertEquals(15050L, PayFastPay.cents(new BigDecimal("150.5")));
		assertEquals("https://api.payfast.co.za/refunds/1089250?testing=true", PayFastPay.refundUrl(SANDBOX, "1089250"));
		Map<String, String> v = Map.of("version", "v1", "merchant-id", "10000100", "amount", "100");
		assertEquals(PayFastPay.md5("amount=100&merchant-id=10000100&passphrase=jt7NOE43FZPn&version=v1"),
				PayFastPay.apiSignature(v, "jt7NOE43FZPn"));
	}

	@Test
	void railRouting() {
		assertEquals(PaymentRail.PAYFAST, PaymentRail.of("payfast", "ZAR"));
		assertEquals("PayFast", PaymentRails.label("payfast"));
	}
}
