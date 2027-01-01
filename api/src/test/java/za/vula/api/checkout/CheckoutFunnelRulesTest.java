package za.vula.api.checkout;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CheckoutFunnelRulesTest {
	@Test
	void stageTransitionsFollowTheFunnel() {
		assertTrue(CheckoutFunnelRules.canTransition("STARTED", "REDIRECTED_TO_PAYSTACK"));
		assertTrue(CheckoutFunnelRules.canTransition("REDIRECTED_TO_PAYSTACK", "PAID"));
		assertTrue(CheckoutFunnelRules.canTransition("REDIRECTED_TO_PAYSTACK", "ABANDONED"));
		assertTrue(CheckoutFunnelRules.canTransition("STARTED", "DECLINED"));
		assertFalse(CheckoutFunnelRules.canTransition("PAID", "DECLINED"));
		assertFalse(CheckoutFunnelRules.canTransition("PAID", "ABANDONED"));
		assertFalse(CheckoutFunnelRules.canTransition("DECLINED", "ABANDONED"));
		assertFalse(CheckoutFunnelRules.canTransition("STARTED", "STARTED"));
		assertTrue(CheckoutFunnelRules.canTransition("ABANDONED", "PAID"), "late confirmation wins");
		assertTrue(CheckoutFunnelRules.canTransition("DECLINED", "PAID"), "retry that succeeds wins");
	}

	@Test
	void paystackOutcomeReadsChannelAndGatewayReason() throws Exception {
		var data = new ObjectMapper().readTree("""
				{"status":"failed","channel":"card","gateway_response":"Declined by bank, card 4111 1111 1111 1111"}
				""");
		var out = CheckoutFunnelRules.parsePaystack(data, false);
		assertEquals("DECLINED", out.stage());
		assertEquals("card", out.channel());
		assertFalse(out.reason().contains("4111"), "card-like digits are redacted");
		var paid = CheckoutFunnelRules.parsePaystack(new ObjectMapper().readTree("{\"channel\":\"apple_pay\"}"), true);
		assertEquals("PAID", paid.stage());
		assertEquals("apple_pay", paid.channel());
		assertNull(paid.reason());
		assertEquals("capitec_pay", CheckoutFunnelRules.normaliseChannel("capitec"));
		assertEquals("bank_transfer", CheckoutFunnelRules.normaliseChannel("bank_transfer"));
	}

	@Test
	void preferenceKeysAreValidated() {
		assertEquals("snapscan_zapper", CheckoutFunnelRules.preference(" SnapScan_Zapper "));
		assertThrows(IllegalArgumentException.class, () -> CheckoutFunnelRules.preference("bitcoin"));
		assertThrows(IllegalArgumentException.class, () -> CheckoutFunnelRules.preference(null));
		assertEquals(8, CheckoutFunnelRules.PREFERENCES.size());
	}

	@Test
	void payFastCalloutNeedsHighAbandonmentAndPayFastStyleAnswers() {
		Map<String, Long> answers = Map.of("snapscan_zapper", 2L, "pay_later", 1L, "card", 7L);
		assertTrue(CheckoutFunnelRules.considerPayFast(25.0, answers));
		assertFalse(CheckoutFunnelRules.considerPayFast(20.0, answers), "abandonment must be over 20%");
		assertFalse(CheckoutFunnelRules.considerPayFast(40.0, Map.of("snapscan_zapper", 2L, "card", 8L)));
		assertFalse(CheckoutFunnelRules.considerPayFast(40.0, Map.of()));
		assertEquals(30.0, CheckoutFunnelRules.payFastSignalPct(answers));
	}

	@Test
	void csvCellsAreEscapedAndFormulaSafe() {
		assertEquals("\"a,b\"", CheckoutFunnelRules.csvCell("a,b"));
		assertEquals("'=SUM(A1)", CheckoutFunnelRules.csvCell("=SUM(A1)"));
		assertEquals("", CheckoutFunnelRules.csvCell(null));
	}
}
