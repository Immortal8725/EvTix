package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.domain.Ticket;

class BuyerRefundRuleTest {
	private static Ticket ticket(UUID owner, String status) {
		Ticket t = new Ticket();
		t.setUserId(owner);
		t.setStatus(status);
		return t;
	}

	@Test
	void ownValidTicketCanBeRefunded() {
		UUID buyer = UUID.randomUUID();
		assertFalse(CommerceService.blocksBuyerRefund(buyer, ticket(buyer, "valid")));
		assertFalse(CommerceService.blocksBuyerRefund(buyer, ticket(buyer, "transferred")));
	}

	@Test
	void sentSoldOrScannedTicketBlocksRefund() {
		UUID buyer = UUID.randomUUID();
		assertTrue(CommerceService.blocksBuyerRefund(buyer, ticket(UUID.randomUUID(), "valid")));
		assertTrue(CommerceService.blocksBuyerRefund(buyer, ticket(buyer, "used")));
	}
}
