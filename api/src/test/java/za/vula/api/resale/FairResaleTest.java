package za.vula.api.resale;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.WaitlistEntry;

class FairResaleTest {
	private static WaitlistEntry offer(UUID user, OffsetDateTime until) {
		WaitlistEntry w = new WaitlistEntry();
		w.setUserId(user);
		w.setStatus("notified");
		w.setFlashWindowExpires(until);
		return w;
	}

	@Test
	void faceValueByDefault() {
		assertEquals(new BigDecimal("150.00"), FairResale.cap(new BigDecimal("150"), null));
		assertEquals(new BigDecimal("150.00"), FairResale.cap(new BigDecimal("150"), BigDecimal.ZERO));
		assertTrue(FairResale.capMessage(new BigDecimal("150.00"), BigDecimal.ZERO).contains("face value"));
	}

	@Test
	void organiserMarkupIsCappedAtTenPercent() {
		assertEquals(new BigDecimal("157.50"), FairResale.cap(new BigDecimal("150"), new BigDecimal("5")));
		assertEquals(new BigDecimal("165.00"), FairResale.cap(new BigDecimal("150"), new BigDecimal("50")));
		assertThrows(ApiException.class, () -> FairResale.checkMarkup(new BigDecimal("11")));
		assertThrows(ApiException.class, () -> FairResale.checkMarkup(new BigDecimal("-1")));
		assertEquals(new BigDecimal("7.50"), FairResale.checkMarkup(new BigDecimal("7.5")));
	}

	@Test
	void heldTicketsOnlyCountOthersOpenOffers() {
		UUID me = UUID.randomUUID(), other = UUID.randomUUID();
		OffsetDateTime now = OffsetDateTime.now();
		List<WaitlistEntry> open = List.of(offer(me, now.plusMinutes(5)), offer(other, now.plusMinutes(5)), offer(other, now.minusMinutes(1)));
		assertEquals(1, FairResale.heldForOthers(open, me, now));
		assertEquals(2, FairResale.heldForOthers(open, UUID.randomUUID(), now));
	}

	@Test
	void offersNeverExceedFreedTickets() {
		assertEquals(2, FairResale.toOffer(3, 1, 10));
		assertEquals(1, FairResale.toOffer(3, 0, 1));
		assertEquals(0, FairResale.toOffer(1, 2, 5));
	}

	@Test
	void firstDibsBlocksEveryoneElseUntilItLapses() {
		UUID head = UUID.randomUUID(), other = UUID.randomUUID();
		OffsetDateTime now = OffsetDateTime.now();
		assertTrue(FairResale.firstDibsBlocks(head, now.plusMinutes(10), other, now));
		assertFalse(FairResale.firstDibsBlocks(head, now.plusMinutes(10), head, now));
		assertFalse(FairResale.firstDibsBlocks(head, now.minusSeconds(1), other, now));
		assertFalse(FairResale.firstDibsBlocks(null, null, other, now));
	}
}
