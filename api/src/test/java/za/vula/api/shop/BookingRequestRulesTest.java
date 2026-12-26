package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class BookingRequestRulesTest {

	@Test
	void rejectsSelfBooking() {
		UUID user = UUID.randomUUID();
		assertThrows(ApiException.class, () -> BookingRequestRules.requireNotSelfBooking(user, user));
		assertDoesNotThrow(() -> BookingRequestRules.requireNotSelfBooking(user, UUID.randomUUID()));
	}

	@Test
	void validatesCreateFields() {
		assertEquals("Wedding Photography", BookingRequestRules.requireServiceTitle("  Wedding   Photography "));
		assertThrows(ApiException.class, () -> BookingRequestRules.requireServiceTitle("   "));
		assertThrows(ApiException.class, () -> BookingRequestRules.requireServiceTitle("a".repeat(141)));

		assertEquals("Johannesburg", BookingRequestRules.cleanCity("  Johannesburg  "));
		assertEquals("", BookingRequestRules.cleanCity(null));
		assertThrows(ApiException.class, () -> BookingRequestRules.cleanCity("x".repeat(81)));

		assertNull(BookingRequestRules.cleanBudgetCents(null));
		assertEquals(450_000L, BookingRequestRules.cleanBudgetCents(450_000L));
		assertThrows(ApiException.class, () -> BookingRequestRules.cleanBudgetCents(-1L));
		assertThrows(ApiException.class, () -> BookingRequestRules.cleanBudgetCents(500_000_001L));

		assertEquals(LocalDate.of(2027, 1, 16), BookingRequestRules.parseRequestedDate("2027-01-16"));
		assertNull(BookingRequestRules.parseRequestedDate("  "));
		assertThrows(ApiException.class, () -> BookingRequestRules.parseRequestedDate("16/01/2027"));
	}

	@Test
	void providerOnlyCanAcceptOrDeclinePendingRequest() {
		UUID requester = UUID.randomUUID();
		UUID provider = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();

		assertEquals(BookingRequestRules.STATUS_ACCEPTED,
				BookingRequestRules.validateRespondTransition(provider, requester, provider, "PENDING", "accepted"));
		assertEquals(BookingRequestRules.STATUS_DECLINED,
				BookingRequestRules.validateRespondTransition(provider, requester, provider, "PENDING", "decline"));

		// Requester and strangers cannot accept or decline
		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(requester, requester, provider, "PENDING", "ACCEPTED"));
		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(stranger, requester, provider, "PENDING", "DECLINED"));
	}

	@Test
	void requesterOnlyCanCancelPendingRequest() {
		UUID requester = UUID.randomUUID();
		UUID provider = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();

		assertEquals(BookingRequestRules.STATUS_CANCELED,
				BookingRequestRules.validateRespondTransition(requester, requester, provider, "PENDING", "cancelled"));

		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(provider, requester, provider, "PENDING", "CANCELED"));
		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(stranger, requester, provider, "PENDING", "CANCELED"));
	}

	@Test
	void nonPendingRequestsCannotTransitionAgain() {
		UUID requester = UUID.randomUUID();
		UUID provider = UUID.randomUUID();

		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(provider, requester, provider, "ACCEPTED", "DECLINED"));
		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(requester, requester, provider, "DECLINED", "CANCELED"));
		assertThrows(ApiException.class,
				() -> BookingRequestRules.validateRespondTransition(provider, requester, provider, "CANCELED", "ACCEPTED"));
	}

	@Test
	void formatsZarAndDmMessagesCleanly() {
		assertEquals("R4 500", BookingRequestRules.formatZar(450_000L));
		assertEquals("R1 250.50", BookingRequestRules.formatZar(125_050L));

		String summary = BookingRequestRules.formatDmSummary(
				"Kasi Lens Studio",
				"Full-Day Wedding Photography",
				LocalDate.of(2027, 1, 16),
				"Pretoria",
				450_000L,
				"120 guests, ceremony starts at 11:00");
		assertTrue(summary.contains("Quote request for Full-Day Wedding Photography (Kasi Lens Studio)"));
		assertTrue(summary.contains("Date: 16 Jan 2027"));
		assertTrue(summary.contains("City: Pretoria"));
		assertTrue(summary.contains("Budget: R4 500"));
		assertTrue(summary.contains("120 guests"));

		String accepted = BookingRequestRules.formatDmStatusUpdate("ACCEPTED", "Full-Day Wedding Photography", "Available! Deposit secures the date.");
		assertTrue(accepted.contains("Accepted quote request: Full-Day Wedding Photography"));
		assertTrue(accepted.contains("Available! Deposit secures the date."));

		String cancelled = BookingRequestRules.formatDmStatusUpdate("CANCELED", "DJ Set", "");
		assertTrue(cancelled.contains("Cancelled quote request: DJ Set"));
	}
}
