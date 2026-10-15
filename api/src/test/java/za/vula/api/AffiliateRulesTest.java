package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import za.vula.api.affiliates.AffiliateRules;
import za.vula.api.common.ApiException;

class AffiliateRulesTest {
	@Test
	void commissionIsAShareOfTheBookingFeeRoundedDown() {
		assertEquals(new BigDecimal("4.12"), AffiliateRules.commission(new BigDecimal("13.75"), new BigDecimal("30")));
		assertEquals(new BigDecimal("0.00"), AffiliateRules.commission(BigDecimal.ZERO, new BigDecimal("30")));
		assertEquals(new BigDecimal("0.00"), AffiliateRules.commission(new BigDecimal("10"), BigDecimal.ZERO));
		assertEquals(new BigDecimal("0.00"), AffiliateRules.commission(null, new BigDecimal("30")));
	}

	@Test
	void shareAndStatusAreBounded() {
		assertEquals(new BigDecimal("25.50"), AffiliateRules.share("25,5"));
		assertThrows(ApiException.class, () -> AffiliateRules.share("51"));
		assertThrows(ApiException.class, () -> AffiliateRules.share("-1"));
		assertThrows(ApiException.class, () -> AffiliateRules.share("lots"));
		assertEquals("paused", AffiliateRules.status("Paused"));
		assertThrows(ApiException.class, () -> AffiliateRules.status("deleted"));
	}

	@Test
	void whoEarns() {
		BigDecimal fee = new BigDecimal("10");
		assertTrue(AffiliateRules.earns(true, false, "online", fee));
		assertFalse(AffiliateRules.earns(false, false, "online", fee), "paused or no role");
		assertFalse(AffiliateRules.earns(true, true, "online", fee), "own purchase");
		assertFalse(AffiliateRules.earns(true, false, "door", fee), "door sale");
		assertFalse(AffiliateRules.earns(true, false, "online", BigDecimal.ZERO), "free order");
	}

	@Test
	void payoutRequestsNeedAVerifiedBankAndR100() {
		assertThrows(ApiException.class, () -> AffiliateRules.canRequest(new BigDecimal("500"), "pending_check"));
		assertThrows(ApiException.class, () -> AffiliateRules.canRequest(new BigDecimal("99.99"), "verified"));
		assertDoesNotThrow(() -> AffiliateRules.canRequest(new BigDecimal("100"), "verified"));
	}

	@Test
	void payoutMovesFollowTheSameWordsAsOrganiserPayouts() {
		assertEquals("approved", AffiliateRules.next("requested", "approve"));
		assertEquals("held", AffiliateRules.next("approved", "hold"));
		assertEquals("approved", AffiliateRules.next("held", "release"));
		assertEquals("paid", AffiliateRules.next("approved", "paid"));
		assertEquals("rejected", AffiliateRules.next("held", "reject"));
		assertThrows(ApiException.class, () -> AffiliateRules.next("requested", "paid"));
		assertThrows(ApiException.class, () -> AffiliateRules.next("paid", "reject"));
		assertThrows(ApiException.class, () -> AffiliateRules.next("requested", "explode"));
	}

	@Test
	void bankAndReferenceChecks() {
		var b = AffiliateRules.bank("Capitec", "", "1234 567 890", "", "T Mokoena");
		assertEquals("470010", b.branchCode());
		assertEquals("7890", b.last4());
		assertEquals("cheque", b.accountType());
		assertThrows(ApiException.class, () -> AffiliateRules.bank("Bank of Mars", "", "1234567890", "", "T"));
		assertThrows(ApiException.class, () -> AffiliateRules.bank("FNB", "", "1111111111", "", "T Mokoena"));
		assertThrows(ApiException.class, () -> AffiliateRules.bankReference("x"));
		assertEquals("FNB-2026-1015", AffiliateRules.bankReference(" FNB-2026-1015 "));
		assertThrows(ApiException.class, () -> AffiliateRules.reason("no", "reason"));
	}
}
