package za.vula.api.split;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.GroupBooking;
import za.vula.api.domain.GroupMember;
import za.vula.api.domain.Order;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.GroupBookingRepo;
import za.vula.api.repo.GroupMemberRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.resale.WaitlistService;
import za.vula.api.service.NotifyService;

class SplitDeadlineTest {
	final OffsetDateTime now = OffsetDateTime.parse("2026-11-04T20:00:00+02:00");
	GroupBookingRepo groups = mock(GroupBookingRepo.class);
	GroupMemberRepo members = mock(GroupMemberRepo.class);
	OrderRepo orders = mock(OrderRepo.class);
	TicketTypeRepo types = mock(TicketTypeRepo.class);
	EventRepo events = mock(EventRepo.class);
	UserRepo users = mock(UserRepo.class);
	NotifyService notify = mock(NotifyService.class);
	WaitlistService waitlist = mock(WaitlistService.class);
	VulaProperties props = mock(VulaProperties.class);
	SplitDeadlineService job;
	TicketType tt;
	GroupBooking g;
	List<GroupMember> rows;
	User leader;

	@BeforeEach
	void setUp() {
		job = new SplitDeadlineService(groups, members, orders, types, events, users, notify, waitlist, props, 60);
		when(props.publicWeb()).thenReturn("https://azantix.co.za");
		tt = new TicketType();
		tt.setId(UUID.randomUUID());
		tt.setPrice(new BigDecimal("150"));
		tt.setQuantityAvailable(10);
		tt.setQuantityHeld(3);
		when(types.lockById(tt.getId())).thenReturn(Optional.of(tt));
		leader = new User();
		leader.setId(UUID.randomUUID());
		when(users.findById(leader.getId())).thenReturn(Optional.of(leader));
		g = new GroupBooking();
		g.setId(UUID.randomUUID());
		g.setLeaderUserId(leader.getId());
		g.setEventId(UUID.randomUUID());
		g.setTicketTypeId(tt.getId());
		g.setTotalTickets(3);
		g.setStatus("open");
		g.setPaymentDeadline(now.minusMinutes(1));
		rows = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			GroupMember m = new GroupMember();
			m.setId(UUID.randomUUID());
			m.setGroupBookingId(g.getId());
			m.setInvitedPhone("+2782000000" + i);
			m.setStatus("invited");
			rows.add(m);
		}
		rows.get(0).setUserId(leader.getId());
		when(members.findByGroupBookingId(g.getId())).thenReturn(rows);
		when(groups.findTop200ByStatusInAndPaymentDeadlineBeforeOrderByPaymentDeadlineAsc(any(), any()))
				.thenAnswer(inv -> List.of(g).stream()
						.filter(x -> ((java.util.Collection<?>) inv.getArgument(0)).contains(x.getStatus())).toList());
	}

	@Test
	void nobodyPaidReleasesEveryHold() {
		assertEquals(1, job.settle(now));
		assertEquals("expired", g.getStatus());
		assertEquals(0, tt.getQuantityHeld());
		assertEquals(13, tt.getQuantityAvailable());
		rows.forEach(m -> assertEquals("released", m.getStatus()));
		verify(notify, atLeastOnce()).whatsapp(eq(leader), eq("split_expired"), anyString());
		verify(waitlist).offerFreed(g.getEventId());
	}

	@Test
	void someonePaidOffersUnpaidSeatsToTheCircleThenReleases() {
		rows.get(0).setStatus("paid");
		tt.setQuantityHeld(2);
		job.settle(now);
		assertEquals("circle", g.getStatus());
		GroupMember seat = rows.get(1);
		assertEquals("circle", seat.getStatus());
		assertEquals("unassigned", seat.getInvitedPhone());
		assertEquals(now.plusMinutes(60), seat.getCircleOfferUntil());
		assertEquals(2, tt.getQuantityHeld(), "seats stay held during the circle window");
		verify(notify).whatsapp(eq(leader), eq("split_circle"), anyString());
		assertTrue(SplitDeadlineRules.canStillPay(g.getStatus(), seat.getStatus(), g.getPaymentDeadline(),
				seat.getCircleOfferUntil(), now.plusMinutes(30)));

		// Inside the window nothing moves.
		job.settle(now.plusMinutes(30));
		assertEquals("circle", g.getStatus());

		// Someone in the circle takes one seat; the other lapses.
		rows.get(2).setStatus("paid");
		job.settle(now.plusMinutes(61));
		assertEquals("closed", g.getStatus());
		assertEquals("released", seat.getStatus());
		assertEquals(1, tt.getQuantityHeld());
		assertEquals(11, tt.getQuantityAvailable());
		verify(waitlist).offerFreed(g.getEventId());
	}

	@Test
	void waitsWhileAShareIsMidPayment() {
		Order pending = new Order();
		pending.setId(UUID.randomUUID());
		pending.setStatus("payment_pending");
		rows.get(1).setOrderId(pending.getId());
		when(orders.findById(pending.getId())).thenReturn(Optional.of(pending));
		assertEquals(0, job.settle(now));
		assertEquals("open", g.getStatus());
		verify(notify, never()).whatsapp(any(), anyString(), anyString());
	}

	@Test
	void lapsedOrderSeatIsNotReleasedTwice() {
		rows.get(0).setStatus("paid");
		Order lapsed = new Order();
		lapsed.setId(UUID.randomUUID());
		lapsed.setStatus("expired");
		rows.get(1).setOrderId(lapsed.getId());
		when(orders.findById(lapsed.getId())).thenReturn(Optional.of(lapsed));
		tt.setQuantityHeld(1); // seat 1 already went back to stock with its order
		job.settle(now);
		assertNull(rows.get(1).getOrderId(), "the circle seat is held again");
		assertEquals(2, tt.getQuantityHeld());
		assertEquals(9, tt.getQuantityAvailable());
		job.settle(now.plusHours(2));
		assertEquals(0, tt.getQuantityHeld());
		assertEquals(11, tt.getQuantityAvailable());
	}

	@Test
	void rules() {
		assertEquals(SplitDeadlineRules.AtDeadline.RELEASE_ALL, SplitDeadlineRules.atDeadline(0, 3));
		assertEquals(SplitDeadlineRules.AtDeadline.OFFER_CIRCLE, SplitDeadlineRules.atDeadline(1, 2));
		assertEquals(SplitDeadlineRules.AtDeadline.CLOSE, SplitDeadlineRules.atDeadline(3, 0));
		assertEquals(Duration.ofMinutes(15), SplitDeadlineRules.circleWindow(1));
		assertEquals(Duration.ofMinutes(720), SplitDeadlineRules.circleWindow(5000));
		assertEquals(Duration.ofMinutes(120), SplitDeadlineRules.circleWindow(0));
		assertFalse(SplitDeadlineRules.canStillPay("open", "invited", now.minusMinutes(1), null, now));
		assertTrue(SplitDeadlineRules.canStillPay("open", "invited", now.plusMinutes(1), null, now));
		assertFalse(SplitDeadlineRules.canStillPay("expired", "invited", now.plusMinutes(1), null, now));
		assertFalse(SplitDeadlineRules.canStillPay("circle", "released", null, now.plusMinutes(5), now));
	}
}
