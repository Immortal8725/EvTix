package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import za.vula.api.attendance.*;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.*;
import za.vula.api.repo.*;
import za.vula.api.common.QrKeys;

/** Paid events: self check-in is register-only, never uses the ticket, and is off by default. */
class PaidSelfCheckInTest {
	static final String SECRET = "test-secret-test-secret-test-secret";
	AttendanceRepo repo = mock(AttendanceRepo.class);
	TicketRepo tickets = mock(TicketRepo.class);
	EventRepo events = mock(EventRepo.class);
	TicketTypeRepo types = mock(TicketTypeRepo.class);
	VulaProperties props = mock(VulaProperties.class);
	AttendanceService svc;
	Event event = new Event();
	Ticket ticket = new Ticket();
	User user = new User();
	Attendance[] stored = new Attendance[1];

	@BeforeEach
	void setUp() {
		when(props.qr()).thenReturn(new VulaProperties.Qr(SECRET, 24, null));
		svc = new AttendanceService(repo, mock(StudentProfileRepo.class), mock(StudentCardRepo.class), tickets, events,
				mock(UserRepo.class), props, mock(SeriesService.class), types);
		event.setId(UUID.randomUUID());
		event.setAttendanceRegister(true);
		user.setId(UUID.randomUUID());
		ticket.setId(UUID.randomUUID());
		ticket.setEventId(event.getId());
		ticket.setUserId(user.getId());
		ticket.setStatus("valid");
		when(events.findById(event.getId())).thenReturn(Optional.of(event));
		when(tickets.findByEventIdAndUserId(event.getId(), user.getId())).thenReturn(List.of(ticket));
		when(repo.findByEventIdAndUserIdAndSessionIdIsNull(any(), any())).thenAnswer(i -> Optional.ofNullable(stored[0]));
		when(repo.saveAndFlush(any())).thenAnswer(i -> stored[0] = i.getArgument(0));
		when(repo.save(any())).thenAnswer(i -> stored[0] = i.getArgument(0));
	}

	private void price(String p) {
		TicketType tt = new TicketType();
		tt.setPrice(new BigDecimal(p));
		when(types.findByEventIdOrderBySortOrderAsc(event.getId())).thenReturn(List.of(tt));
	}

	private Map<String, Object> scanScreen() {
		String key = QrKeys.eventKey(SECRET, event.getId());
		String code = AttendanceRules.venueCode(key, event.getId(), AttendanceRules.venueStep(Instant.now()));
		return svc.selfCheckIn(user, event.getId(), new HashMap<>(Map.of("code", code)));
	}

	@Test
	void paidEventDefaultsToNoSelfCheckIn() {
		price("80.00");
		assertFalse(svc.selfCheckInAllowed(event));
		ApiException e = assertThrows(ApiException.class, this::scanScreen);
		assertTrue(e.getMessage().contains("Show your ticket at the door"));
		assertEquals("valid", ticket.getStatus());
	}

	@Test
	void freeEventDefaultsOn() {
		price("0");
		assertTrue(svc.selfCheckInAllowed(event));
	}

	@Test
	void selfCheckInLeavesPaidTicketValidRefundableAndGateStillAdmits() {
		price("80.00");
		event.setSelfCheckin(true); // organiser opted in
		Map<String, Object> r = scanScreen();
		assertEquals(true, r.get("marked"));
		assertEquals("venue_qr", stored[0].getMethod());
		// Ticket untouched: still valid, never scanned, buyer can still refund / transfer.
		assertEquals("valid", ticket.getStatus());
		assertEquals(0, ticket.getScanCount());
		assertFalse(CommerceService.blocksBuyerRefund(user.getId(), ticket));
		// Gate scan afterwards: ticket not scanned so the gate admits, and the register row becomes a gate mark.
		assertEquals(za.vula.api.common.GateSyncRules.Outcome.ADMIT, za.vula.api.common.GateSyncRules.decide(ticket.getScanCount() > 0));
		var mark = svc.fromTicketScan(ticket, event, UUID.randomUUID(), java.time.OffsetDateTime.now(), null);
		assertNotNull(mark);
		assertFalse(AttendanceRules.gateDuplicate(mark.marked(), mark.row().getMethod()));
		assertEquals("ticket", stored[0].getMethod());
		// A second gate scan of the same session is a duplicate.
		var again = svc.fromTicketScan(ticket, event, UUID.randomUUID(), java.time.OffsetDateTime.now(), null);
		assertTrue(AttendanceRules.gateDuplicate(again.marked(), again.row().getMethod()));
	}

	@Test
	void rules() {
		assertFalse(AttendanceRules.selfCheckInAllowed(null, true));
		assertTrue(AttendanceRules.selfCheckInAllowed(null, false));
		assertTrue(AttendanceRules.selfCheckInAllowed(true, true));
		assertFalse(AttendanceRules.selfCheckInAllowed(false, false));
		assertTrue(AttendanceRules.paid(List.of(BigDecimal.ZERO, new BigDecimal("50"))));
		assertFalse(AttendanceRules.paid(List.of(BigDecimal.ZERO)));
		assertFalse(AttendanceRules.gateDuplicate(false, "nfc_tag"));
		assertTrue(AttendanceRules.gateDuplicate(false, "card"));
	}
}
