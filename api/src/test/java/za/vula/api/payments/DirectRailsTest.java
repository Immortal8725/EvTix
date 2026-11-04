package za.vula.api.payments;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;

class DirectRailsTest {
	static final SnapScanPay.Config SS = new SnapScanPay.Config("shopalot", "api-key", "hook-key");
	final ObjectMapper m = new ObjectMapper();

	@Test
	void strictPaymentUrlInCents() {
		String u = SnapScanPay.paymentUrl(SS, "SSABC", new BigDecimal("10"), "https://w/o", null);
		assertEquals("https://pos.snapscan.io/qr/shopalot?id=SSABC&amount=1000&strict=true&s_url=https%3A%2F%2Fw%2Fo", u);
	}

	@Test
	void webhookSignatureAndPayload() {
		String json = "{\"merchantReference\":\"SSABC\",\"status\":\"completed\"}";
		String raw = "payload=" + URLEncoder.encode(json, StandardCharsets.UTF_8);
		String auth = "SnapScan signature=" + SnapScanPay.hmac("hook-key", raw);
		assertTrue(SnapScanPay.validSignature(SS, raw, auth));
		assertFalse(SnapScanPay.validSignature(SS, raw + "x", auth));
		assertFalse(SnapScanPay.validSignature(SS, raw, null));
		assertFalse(SnapScanPay.validSignature(new SnapScanPay.Config("s", "k", "other"), raw, auth));
		assertEquals(json, SnapScanPay.payload(raw));
		assertEquals("Basic YXBpLWtleTo=", SnapScanPay.basicAuth(SS));
	}

	@Test
	void onlyConfirmedFullPaymentsSettle() throws Exception {
		var ok = m.readTree("{\"status\":\"completed\",\"merchantReference\":\"SSABC\",\"totalAmount\":1550,\"tipAmount\":50,\"transactionType\":\"payment\"}");
		assertTrue(SnapScanPay.settles(ok, "SSABC", new BigDecimal("15.00")));
		assertFalse(SnapScanPay.settles(ok, "SSABC", new BigDecimal("15.01")));
		assertFalse(SnapScanPay.settles(ok, "OTHER", new BigDecimal("15.00")));
		var refund = m.readTree("{\"status\":\"completed\",\"merchantReference\":\"SSABC\",\"totalAmount\":1500,\"transactionType\":\"refund\"}");
		assertFalse(SnapScanPay.settles(refund, "SSABC", new BigDecimal("15.00")));
		var pending = m.readTree("{\"status\":\"pending\",\"merchantReference\":\"SSABC\",\"totalAmount\":1500}");
		assertFalse(SnapScanPay.settles(pending, "SSABC", new BigDecimal("15.00")));
	}

	@Test
	void unconfiguredRailsFallBackToPeach() {
		// No SnapScan keys and no direct Capitec client in tests, so both brands stay on Peach.
		assertEquals(PaymentRail.PEACH, PaymentRail.of("snapscan", "ZAR"));
		assertEquals(PaymentRail.PEACH, PaymentRail.of("capitec", "ZAR"));
		assertFalse(CapitecPayDirect.configured());
		assertEquals(List.of("capitec", "snapscan"), PaymentRails.visible(List.of("capitec", "snapscan"), true, false, false, false, BigDecimal.TEN));
		assertEquals(List.of(), PaymentRails.visible(List.of("capitec", "snapscan"), false, false, false, false, BigDecimal.TEN));
	}
}
