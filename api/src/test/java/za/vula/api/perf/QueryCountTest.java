package za.vula.api.perf;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.Util;
import za.vula.api.domain.Event;
import za.vula.api.domain.EventInterest;
import za.vula.api.domain.Order;
import za.vula.api.domain.OrderItem;
import za.vula.api.domain.OrganizerFollow;
import za.vula.api.domain.Staff;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.refunds.RefundController;
import za.vula.api.repo.EventInterestRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderItemRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerFollowRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AuthUser;
import za.vula.api.web.ApiController;

/**
 * N+1 guard: the list endpoints must use the same number of SQL statements whether a list has a few rows or many.
 * Needs a throwaway Postgres: VULA_TEST_DB_URL=jdbc:postgresql://localhost:55432/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}",
		"spring.jpa.properties.hibernate.session_factory.statement_inspector=za.vula.api.perf.QueryCounter",
		"vula.demo=true" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class QueryCountTest {
	@Autowired ApiController api;
	@Autowired RefundController refundsApi;
	@Autowired UserRepo users;
	@Autowired OrganizerRepo organizers;
	@Autowired EventRepo events;
	@Autowired TicketTypeRepo types;
	@Autowired OrderRepo orders;
	@Autowired OrderItemRepo items;
	@Autowired TicketRepo tickets;
	@Autowired StaffRepo staff;
	@Autowired EventInterestRepo interests;
	@Autowired OrganizerFollowRepo follows;

	@AfterEach
	void clear() {
		SecurityContextHolder.clearContext();
	}

	@Test
	void listEndpointsDoNotGrowWithRows() {
		User buyer = users.findByPhone("0822222222").orElseThrow();
		User organiserUser = users.findByPhone("0821111111").orElseThrow();
		var org = organizers.findByUserId(organiserUser.getId()).orElseThrow();
		Event door = events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId()).stream()
				.filter(e -> !staff.findByEventId(e.getId()).isEmpty()).findFirst().orElseThrow();
		Staff scanner = staff.findByEventId(door.getId()).get(0);

		Map<String, int[]> counts = new java.util.LinkedHashMap<>();
		for (int round = 0; round < 2; round++) {
			// Round 0 measures the demo data; round 1 measures again after adding many more rows.
			if (round == 1) grow(buyer, org.getId(), door);
			int i = round;
			as(buyer.getId(), "buyer", null, null);
			record(counts, "GET /events", i, () -> api.events(null, null, null, null, null, null, null, null, null));
			record(counts, "GET /events?radiusKm", i,
					() -> api.events(null, null, null, null, null, null, -26.19, 28.03, 50.0));
			record(counts, "GET /orders/my", i, api::myOrders);
			record(counts, "GET /tickets/my", i, () -> api.myTickets(false));
			record(counts, "GET /refunds/my", i, refundsApi::mine);
			as(organiserUser.getId(), "organizer", null, null);
			record(counts, "GET /organizer/events", i, api::orgEvents);
			record(counts, "GET /organizer/dashboard", i, api::dash);
			as(scanner.getUserId(), "scanner", scanner.getId(), door.getId());
			record(counts, "GET /scan/cache/{eventId}", i, () -> api.cache(door.getId()));
		}
		StringBuilder report = new StringBuilder("\nN+1 query counts (small data -> grown data):\n");
		counts.forEach((k, v) -> report.append(String.format("  %-28s %3d -> %3d%n", k, v[0], v[1])));
		System.out.println(report);
		counts.forEach((k, v) -> {
			assertEquals(v[0], v[1], k + " grew with the data: " + v[0] + " -> " + v[1] + report);
			assertTrue(v[1] <= 12, k + " uses too many queries: " + v[1]);
		});
	}

	private void record(Map<String, int[]> counts, String name, int round, Supplier<?> call) {
		QueryCounter.reset();
		call.get();
		counts.computeIfAbsent(name, k -> new int[2])[round] = QueryCounter.count();
	}

	private void as(UUID id, String role, UUID staffId, UUID eventId) {
		AuthUser user = new AuthUser(id, role, null, staffId, eventId, "Main");
		var auth = new UsernamePasswordAuthenticationToken(user, null,
				List.of(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase())));
		SecurityContextHolder.getContext().setAuthentication(auth);
	}

	/** Adds 8 orders (2 tickets each, at the door event and others), interests, follows and holders. */
	private void grow(User buyer, UUID organizerId, Event door) {
		List<Event> all = events.findByOrganizerIdOrderByStartDateTimeDesc(organizerId);
		for (int n = 0; n < 8; n++) {
			Event e = n % 2 == 0 ? door : all.get(n % all.size());
			TicketType tt = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).get(0);
			User holder = new User();
			holder.setPhone("089" + String.format("%07d", (int) (Math.random() * 10_000_000)));
			holder.setFirstName("Holder" + n);
			holder.setRole("buyer");
			users.save(holder);
			Order o = new Order();
			o.setUserId(buyer.getId());
			o.setEventId(e.getId());
			o.setStatus("paid");
			o.setSubtotal(tt.getPrice().multiply(BigDecimal.TWO));
			o.setPlatformFee(BigDecimal.ONE);
			o.setTotal(o.getSubtotal().add(BigDecimal.ONE));
			o.setPaymentMethod("eft");
			o.setPaymentCompletedAt(OffsetDateTime.now());
			o.setHoldExpiresAt(OffsetDateTime.now());
			o = orders.save(o);
			OrderItem it = new OrderItem();
			it.setOrderId(o.getId());
			it.setTicketTypeId(tt.getId());
			it.setQuantity(2);
			it.setUnitPrice(tt.getPrice());
			it.setTotalPrice(o.getSubtotal());
			items.save(it);
			for (int k = 0; k < 2; k++) {
				Ticket t = new Ticket();
				t.setOrderId(o.getId());
				t.setOrderItemId(it.getId());
				t.setTicketTypeId(tt.getId());
				t.setEventId(e.getId());
				t.setUserId(k == 0 ? buyer.getId() : holder.getId());
				t.setBookingReference(Util.bookingRef());
				t.setStatus("valid");
				t.setQrSeed(Util.randomHex(16));
				tickets.save(t);
			}
			EventInterest in = new EventInterest();
			in.setEventId(e.getId());
			in.setUserId(holder.getId());
			interests.save(in);
			OrganizerFollow f = new OrganizerFollow();
			f.setUserId(holder.getId());
			f.setOrganizerId(organizerId);
			follows.save(f);
		}
	}
}
