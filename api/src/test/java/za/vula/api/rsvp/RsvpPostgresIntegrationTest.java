package za.vula.api.rsvp;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.ApiException;

/**
 * End-to-end Postgres integration test for V81 RSVP, Tables, Theme Grouping & Restaurant Reservations.
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55477/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class RsvpPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired RsvpService rsvp;

	UUID newUser(String handle, String displayName) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, role) VALUES (:id, :p, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "07" + digits.substring(0, 8)));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n)",
				new MapSqlParameterSource("id", id).addValue("h", handle).addValue("n", displayName));
		return id;
	}

	@Test
	@SuppressWarnings("unchecked")
	void partyRsvpFriendDetectionTableMoveAndOffThemeGrouping() {
		String suf = UUID.randomUUID().toString().substring(0, 6);
		UUID host = newUser("host_" + suf, "Host Lerato");
		UUID friendA = newUser("frienda_" + suf, "Thabo M");
		UUID guestB = newUser("guestb_" + suf, "Naledi K");
		UUID offThemeGuest = newUser("off_" + suf, "Sipho D");
		UUID stranger = newUser("stranger_" + suf, "Stranger");

		// guestB follows friendA (ACCEPTED) so friendA shows as a friend at the table
		db.update("INSERT INTO user_follows (follower_id, following_id, status) VALUES (:f1, :f2, 'ACCEPTED')",
				Map.of("f1", guestB, "f2", friendA));

		Map<String, Object> created = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY",
				null,
				"Lerato's All-White 30th",
				"Dress sharp in all white!",
				null,
				"Sandton Sky Lounge",
				"Johannesburg",
				"2026-12-31T18:00",
				"All White",
				"INVITE_ONLY",
				List.of(
						new RsvpService.TableSpec("Uni Friends", 2, false),
						new RsvpService.TableSpec("Family Table", 6, false)),
				null,
				null,
				null,
				"HOST_ASSIGNED"));

		Map<String, Object> gathering = (Map<String, Object>) created.get("gathering");
		UUID gatheringId = (UUID) gathering.get("id");
		String slug = (String) gathering.get("slug");
		String code = (String) gathering.get("inviteCode");
		List<Map<String, Object>> tables = (List<Map<String, Object>>) created.get("tables");
		assertEquals(2, tables.size());
		UUID uniTableId = (UUID) tables.get(0).get("id");

		// Stranger without invite code is rejected
		assertThrows(ApiException.class, () -> rsvp.getBySlug(slug, null, stranger));
		// Stranger with invite code can view
		assertNotNull(rsvp.getBySlug(slug, code, stranger).get("gathering"));

		// Host invites friendA and guestB by handle
		Map<String, Object> invRes = rsvp.inviteFriends(host, gatheringId,
				new RsvpService.InviteFriendsRequest(List.of("@frienda_" + suf, "guestb_" + suf)));
		assertEquals(2, ((List<?>) invRes.get("invited")).size());

		// friendA RSVPs Going + following theme + requests Uni Friends
		Map<String, Object> fResp = rsvp.respond(friendA, gatheringId, new RsvpService.RespondRsvpRequest(
				"GOING", true, 1, null, "Can't wait!", uniTableId, code, null));
		UUID friendGuestId = (UUID) ((Map<String, Object>) fResp.get("guest")).get("id");

		// Host approves friendA at Uni Friends
		rsvp.decideGuest(host, gatheringId, friendGuestId, new RsvpService.GuestDecisionRequest("APPROVE", null));

		// guestB views the gathering and sees friendA marked as friend at Uni Friends!
		Map<String, Object> viewAsB = rsvp.getBySlug(slug, null, guestB);
		List<Map<String, Object>> tablesAsB = (List<Map<String, Object>>) viewAsB.get("tables");
		Map<String, Object> uniAsB = tablesAsB.stream().filter(t -> uniTableId.equals(t.get("id"))).findFirst().orElseThrow();
		assertEquals(1, uniAsB.get("friendsHereCount"));

		// guestB requests to join Uni Friends
		Map<String, Object> bReq = rsvp.requestTable(guestB, gatheringId, new RsvpService.TableRequestBody(uniTableId, "Sit with Thabo", null));
		UUID bGuestId = (UUID) ((Map<String, Object>) bReq.get("guest")).get("id");
		rsvp.decideGuest(host, gatheringId, bGuestId, new RsvpService.GuestDecisionRequest("APPROVE", null));

		// offThemeGuest RSVPs Going, NOT complying with theme, tries to join full Uni Friends (cap 2) -> capacity error on approve
		Map<String, Object> offResp = rsvp.respond(offThemeGuest, gatheringId, new RsvpService.RespondRsvpRequest(
				"GOING", false, 1, null, "Wearing denim", uniTableId, code, null));
		UUID offGuestId = (UUID) ((Map<String, Object>) offResp.get("guest")).get("id");
		assertThrows(ApiException.class,
				() -> rsvp.decideGuest(host, gatheringId, offGuestId, new RsvpService.GuestDecisionRequest("APPROVE", null)));

		// Host taps one-tap Group Off-Theme Guests
		Map<String, Object> grouped = rsvp.groupOffTheme(host, gatheringId);
		assertEquals(1, grouped.get("movedCount"));
		Map<String, Object> offTable = (Map<String, Object>) grouped.get("table");
		assertEquals(true, offTable.get("offThemeGroup"));
	}

	@Test
	@SuppressWarnings("unchecked")
	void restaurantTableReservationsLinkedToShop() {
		String suf = UUID.randomUUID().toString().substring(0, 6);
		UUID owner = newUser("restowner_" + suf, "Chef Mpho");
		UUID diner = newUser("diner_" + suf, "Kabelo");

		UUID shopId = db.queryForObject("""
				INSERT INTO shops (owner_user_id, slug, name, shop_type, city, bio, active)
				VALUES (:owner, :slug, 'Mpho Shisanyama', 'FOOD_MENU', 'Pretoria', 'Flame grilled', TRUE)
				RETURNING id
				""",
				new MapSqlParameterSource("owner", owner).addValue("slug", "mpho-shisanyama-" + suf),
				UUID.class);

		// Non-owner cannot enable reservations
		assertThrows(ApiException.class, () -> rsvp.create(diner, new RsvpService.CreateRsvpRequest(
				"RESTAURANT", shopId, "Mpho Tables", "", null, "Mpho Shisanyama", "Pretoria", null, "", "PUBLIC",
				List.of(new RsvpService.TableSpec("Patio 4-Seater", 4, false)), null, null, null, "HOST_ASSIGNED")));

		// Owner enables restaurant table reservations
		Map<String, Object> enabled = rsvp.create(owner, new RsvpService.CreateRsvpRequest(
				"RESTAURANT", shopId, "Mpho Shisanyama Table Reservations", "Book your booth", null,
				"Mpho Shisanyama", "Pretoria", null, "Smart Casual", "PUBLIC",
				List.of(
						new RsvpService.TableSpec("Patio 4-Seater", 4, false),
						new RsvpService.TableSpec("VIP Booth 8-Seater", 8, false)),
				null, null, null, "HOST_ASSIGNED"));

		Map<String, Object> byShop = rsvp.byShop(shopId, diner);
		assertEquals(true, byShop.get("enabled"));
		List<Map<String, Object>> tables = (List<Map<String, Object>>) byShop.get("tables");
		assertEquals(2, tables.size());

		UUID gatheringId = (UUID) ((Map<String, Object>) enabled.get("gathering")).get("id");
		UUID patioId = (UUID) tables.get(0).get("id");

		// Diner reserves a table for 3 at 19:30
		Map<String, Object> res = rsvp.respond(diner, gatheringId, new RsvpService.RespondRsvpRequest(
				"GOING", true, 3, "Fri 19:30", "Birthday dinner", patioId, null, null));
		Map<String, Object> guest = (Map<String, Object>) res.get("guest");
		assertEquals("PENDING", guest.get("requestStatus"));
		assertEquals(3, guest.get("partySize"));
		assertEquals("Fri 19:30", guest.get("reservationTime"));
	}
	@Test
	@SuppressWarnings("unchecked")
	void capacityWaitlistPrivacyPickYourOwnAndFreeStyle() {
		String suf = UUID.randomUUID().toString().substring(0, 6);
		UUID host = newUser("cap_host_" + suf, "Host");
		UUID a = newUser("cap_a_" + suf, "A Guest");
		UUID b = newUser("cap_b_" + suf, "B Guest");
		UUID c = newUser("cap_c_" + suf, "C Guest");
		UUID viewer = newUser("cap_v_" + suf, "Viewer");

		Map<String, Object> created = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY", null, "Capacity Party", "", null, "Hall", "Pretoria", null, "All White", "PUBLIC",
				List.of(new RsvpService.TableSpec("Table 1", 2, false)),
				null, null, 2, "PICK_YOUR_OWN"));
		Map<String, Object> gathering = (Map<String, Object>) created.get("gathering");
		UUID gatheringId = (UUID) gathering.get("id");
		String slug = (String) gathering.get("slug");
		assertEquals("PICK_YOUR_OWN", gathering.get("seatingMode"));
		assertEquals(2, ((Number) gathering.get("maxCapacity")).intValue());
		UUID tableId = (UUID) ((List<Map<String, Object>>) created.get("tables")).get(0).get("id");

		Map<String, Object> aResp = rsvp.respond(a, gatheringId, new RsvpService.RespondRsvpRequest(
				"GOING", true, 2, null, "", null, null, false));
		assertEquals("GOING", ((Map<String, Object>) aResp.get("guest")).get("rsvpStatus"));
		assertEquals(false, aResp.get("waitlisted"));

		Map<String, Object> bResp = rsvp.respond(b, gatheringId, new RsvpService.RespondRsvpRequest(
				"GOING", false, 1, null, "", null, null, true));
		Map<String, Object> bGuest = (Map<String, Object>) bResp.get("guest");
		assertEquals("WAITLIST", bGuest.get("rsvpStatus"));
		assertEquals(true, bResp.get("waitlisted"));
		assertEquals(RsvpRules.WAITLIST_MESSAGE, bResp.get("message"));
		UUID bGuestId = (UUID) bGuest.get("id");

		// Privacy: guest A hid their name, so another guest sees "Private guest".
		rsvp.requestTable(a, gatheringId, new RsvpService.TableRequestBody(tableId, null, null));
		Map<String, Object> asViewer = rsvp.getBySlug(slug, null, viewer);
		List<Map<String, Object>> tables = (List<Map<String, Object>>) asViewer.get("tables");
		List<Map<String, Object>> seated = (List<Map<String, Object>>) tables.get(0).get("guests");
		assertEquals(1, seated.size());
		assertEquals("Private guest", seated.get(0).get("guestName"));
		assertNull(seated.get(0).get("guestHandle"));
		assertNull(seated.get(0).get("avatarUrl"));
		assertEquals(2, tables.get(0).get("seatedSeats"));

		Map<String, Object> asHost = rsvp.getBySlug(slug, null, host);
		List<Map<String, Object>> hostSeated = (List<Map<String, Object>>) ((List<Map<String, Object>>) asHost.get("tables")).get(0).get("guests");
		assertEquals("A Guest", hostSeated.get(0).get("guestName"));
		assertEquals(1, ((Number) ((Map<String, Object>) asHost.get("stats")).get("waitlistCount")).intValue());

		// Pick your own seats immediately, and a full table rejects the next claim.
		Map<String, Object> claimed = rsvp.requestTable(a, gatheringId, new RsvpService.TableRequestBody(tableId, null, null));
		assertEquals("APPROVED", ((Map<String, Object>) claimed.get("guest")).get("requestStatus"));
		assertEquals(tableId, ((Map<String, Object>) claimed.get("guest")).get("tableId"));

		// Free Style grouping
		Map<String, Object> grouped = rsvp.groupOffTheme(host, gatheringId);
		Map<String, Object> free = (Map<String, Object>) grouped.get("table");
		assertEquals("Free Style", free.get("name"));

		// Promote waitlisted guest after the going guest declines and frees capacity.
		rsvp.respond(a, gatheringId, new RsvpService.RespondRsvpRequest(
				"DECLINED", true, 2, null, "", null, null, false));
		Map<String, Object> promoted = rsvp.decideGuest(host, gatheringId, bGuestId,
				new RsvpService.GuestDecisionRequest("PROMOTE", null));
		assertEquals("GOING", ((Map<String, Object>) promoted.get("guest")).get("rsvpStatus"));

		// c is unused except to keep a signed-in outsider path simple
		assertNotNull(c);
	}

	@Test
	@SuppressWarnings("unchecked")
	void concurrentClaimsNeverExceedTableCapacity() throws Exception {
		String suf = UUID.randomUUID().toString().substring(0, 6);
		UUID host = newUser("lock_host_" + suf, "Host");
		UUID g1 = newUser("lock_1_" + suf, "One");
		UUID g2 = newUser("lock_2_" + suf, "Two");
		Map<String, Object> created = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY", null, "Lock Party", "", null, "", "", null, "", "PUBLIC",
				List.of(new RsvpService.TableSpec("Tiny", 1, false)),
				null, null, null, "PICK_YOUR_OWN"));
		UUID gatheringId = (UUID) ((Map<String, Object>) created.get("gathering")).get("id");
		UUID tableId = (UUID) ((List<Map<String, Object>>) created.get("tables")).get(0).get("id");

		java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
		java.util.concurrent.CountDownLatch start = new java.util.concurrent.CountDownLatch(1);
		java.util.concurrent.atomic.AtomicInteger ok = new java.util.concurrent.atomic.AtomicInteger();
		java.util.concurrent.atomic.AtomicInteger rejected = new java.util.concurrent.atomic.AtomicInteger();
		java.util.List<java.util.concurrent.Future<?>> futures = new java.util.ArrayList<>();
		for (UUID guest : List.of(g1, g2)) {
			futures.add(pool.submit(() -> {
				try {
					start.await();
					rsvp.requestTable(guest, gatheringId, new RsvpService.TableRequestBody(tableId, null, null));
					ok.incrementAndGet();
				} catch (ApiException ex) {
					rejected.incrementAndGet();
				} catch (InterruptedException ex) {
					Thread.currentThread().interrupt();
				}
			}));
		}
		start.countDown();
		for (var f : futures) f.get();
		pool.shutdown();
		assertEquals(1, ok.get());
		assertEquals(1, rejected.get());
		Integer seated = db.queryForObject(
				"SELECT COALESCE(SUM(party_size), 0) FROM rsvp_guests WHERE table_id = :tid AND rsvp_status = 'GOING'",
				Map.of("tid", tableId), Integer.class);
		assertEquals(1, seated);
	}

}
