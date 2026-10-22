package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import za.vula.api.common.ApiException;
import za.vula.api.common.GrowthMath;
import za.vula.api.organiser.DoorTill;
import za.vula.api.organiser.DropQueue;
import za.vula.api.organiser.EmbedPolicy;
import za.vula.api.organiser.ResaleCode;
import za.vula.api.organiser.SealRules;
import za.vula.api.organiser.SeatHold;
import za.vula.api.web.HouseController;

class OrganiserGateRulesTest {
	@Test
	void embedRestrictedToListedSites() throws Exception {
		List<String> listed = List.of("https://theatre.example", "https://www.stadium.co.za/tickets");
		assertTrue(EmbedPolicy.allowed("https://theatre.example/", listed));
		assertTrue(EmbedPolicy.allowed("https://WWW.stadium.co.za/path", listed));
		assertFalse(EmbedPolicy.allowed("https://evil.example", listed));
		assertFalse(EmbedPolicy.allowed(null, listed));
		assertFalse(EmbedPolicy.allowed("https://theatre.example", List.of()));
		assertEquals("https://theatre.example", EmbedPolicy.normalize("https://theatre.example/shop"));
		String iframe = EmbedPolicy.iframe("https://evtix.local", "market-night");
		String script = EmbedPolicy.script("https://evtix.local", "market-night");
		assertTrue(iframe.contains("/embed/market-night"));
		assertTrue(iframe.contains("<iframe"));
		assertTrue(script.contains("/embed.js"));
		assertTrue(script.contains("market-night"));
		String csp = EmbedPolicy.frameAncestors(listed);
		assertTrue(csp.contains("https://theatre.example"));
		assertTrue(csp.contains("https://www.stadium.co.za"));
		assertFalse(csp.contains("*"));
		assertGuarded(HouseController.class.getMethod("saveEmbed", UUID.class, Map.class), "ORGANIZER");
	}

	@Test
	void queueLetsPeopleInByBatch() throws Exception {
		OffsetDateTime start = OffsetDateTime.parse("2026-10-05T18:00:00Z");
		List<DropQueue.Person> waiting = List.of(
				new DropQueue.Person("a", 1, "waiting"),
				new DropQueue.Person("b", 2, "waiting"),
				new DropQueue.Person("c", 3, "waiting"),
				new DropQueue.Person("d", 4, "waiting"),
				new DropQueue.Person("e", 5, "waiting"));
		assertEquals(0, DropQueue.batchesDue(start, start.minusSeconds(1), 60));
		assertEquals(List.of("a", "b"), DropQueue.admit(waiting, 2, DropQueue.batchesDue(start, start, 60), 0));
		assertEquals(List.of(), DropQueue.admit(waiting.subList(2, 5), 2, DropQueue.batchesDue(start, start.plusSeconds(30), 60), 2));
		assertEquals(List.of("c", "d"), DropQueue.admit(waiting.subList(2, 5), 2, DropQueue.batchesDue(start, start.plusSeconds(60), 60), 2));
		assertEquals(List.of("e"), DropQueue.admit(List.of(waiting.get(4)), 2, DropQueue.batchesDue(start, start.plusSeconds(120), 60), 4));
		assertFalse(DropQueue.canCheckout(true, "waiting"));
		assertTrue(DropQueue.canCheckout(true, "admitted"));
		assertTrue(DropQueue.canCheckout(false, "waiting"));
		assertGuarded(HouseController.class.getMethod("saveQueue", UUID.class, Map.class), "ORGANIZER");
	}

	@Test
	void sealedCodeRejectedBeforeUnseal() throws Exception {
		OffsetDateTime doors = OffsetDateTime.parse("2026-10-06T18:00:00Z");
		OffsetDateTime unseals = SealRules.unsealsAt(doors, 24);
		assertEquals(doors.minusHours(24), unseals);
		SealRules.Decision early = SealRules.gate(unseals, doors.minusHours(25));
		assertFalse(early.allowed());
		assertTrue(early.message().toLowerCase().contains("sealed"));
		assertFalse(SealRules.showCode(unseals, doors.minusHours(25)));
		assertTrue(SealRules.gate(unseals, doors.minusHours(24)).allowed());
		assertTrue(SealRules.showCode(unseals, doors.minusHours(1)));
		assertTrue(SealRules.gate(null, doors).allowed());
		assertGuarded(HouseController.class.getMethod("saveSeal", UUID.class, Map.class), "ORGANIZER");
	}

	@Test
	void oldResaleCodeRejected() {
		ResaleCode.Pass pass = ResaleCode.reissue("old-seed", "new-seed");
		assertEquals("old-seed", pass.retiredSeed());
		assertEquals("new-seed", pass.liveSeed());
		assertThrows(IllegalArgumentException.class, () -> ResaleCode.reissue("same", "same"));
		ResaleCode.Decision oldCode = ResaleCode.gate("transferred", "old-seed", "new-seed", true);
		assertFalse(oldCode.allowed());
		assertTrue(oldCode.message().toLowerCase().contains("resale"));
		assertFalse(ResaleCode.gate("valid", "old-seed", "new-seed", true).allowed());
		assertTrue(ResaleCode.gate("valid", "new-seed", "new-seed", false).allowed());
		ResaleCode.Decision forged = ResaleCode.gate("valid", "forged-seed", "new-seed", false);
		assertFalse(forged.allowed());
		assertEquals(ResaleCode.INVALID_MESSAGE, forged.message());
		assertEquals(new BigDecimal("385.00"), GrowthMath.maxAsk(new BigDecimal("350.00"), new BigDecimal("1.10")));
	}

	@Test
	void seatCannotBeDoubleSold() throws Exception {
		OffsetDateTime now = OffsetDateTime.parse("2026-10-05T12:00:00Z");
		List<SeatHold.Seat> open = List.of(new SeatHold.Seat("A1", "available", null));
		List<SeatHold.Seat> held = SeatHold.hold(open, List.of("A1"), now, 600);
		assertEquals("held", held.get(0).status());
		IllegalStateException clash = assertThrows(IllegalStateException.class,
				() -> SeatHold.hold(held, List.of("A1"), now.plusMinutes(1), 600));
		assertTrue(clash.getMessage().toLowerCase().contains("double-sold"));
		List<SeatHold.Seat> sold = SeatHold.sell(held, List.of("A1"));
		assertEquals("sold", sold.get(0).status());
		assertThrows(IllegalStateException.class, () -> SeatHold.hold(sold, List.of("A1"), now.plusHours(3), 600));
		assertThrows(IllegalStateException.class, () -> SeatHold.sell(sold, List.of("A1")));
		assertEquals("held", SeatHold.hold(held, List.of("A1"), now.plusSeconds(600), 600).get(0).status());
		assertGuarded(HouseController.class.getMethod("saveSeatMap", UUID.class, Map.class), "ORGANIZER");
	}

	@Test
	void doorTillRefusedForNonStaff() throws Exception {
		for (String role : new String[] { "buyer", "organizer", "organiser", "admin", "vendor", "staff", "scanner", null, "" }) {
			assertFalse(DoorTill.allowed(role));
			assertThrows(ApiException.class, () -> DoorTill.require(role));
		}
		for (String role : new String[] { "supervisor", "SUPERVISOR", " supervisor " }) {
			assertTrue(DoorTill.allowed(role));
			DoorTill.require(role);
		}
		assertFalse(DoorTill.marksOnlineOrderPaid("cash"));
		assertFalse(DoorTill.marksOnlineOrderPaid("card"));
		assertEquals("door_cash", DoorTill.cashStatus());
		assertTrue(DoorTill.cashIsSeparate("door_cash"));
		assertFalse(DoorTill.cashIsSeparate("paid"));
		ApiException refused = assertThrows(ApiException.class, () -> DoorTill.refuseExistingOrder(true));
		assertEquals(403, refused.getStatus().value());
		assertTrue(refused.getMessage().toLowerCase().contains("paid"));
		DoorTill.refuseExistingOrder(false);
		assertSupervisorOnly(HouseController.class.getMethod("doorSale", Map.class));
		assertSupervisorOnly(HouseController.class.getMethod("doorBadge", Map.class));
		assertSupervisorOnly(HouseController.class.getMethod("doorAudit", UUID.class));
	}

	private static void assertSupervisorOnly(Method method) {
		PreAuthorize pre = method.getAnnotation(PreAuthorize.class);
		assertTrue(pre != null && pre.value().equals("hasAnyRole('SUPERVISOR','BOX_OFFICE')"), method.getName());
		assertFalse(pre.value().contains("SCANNER"), method.getName());
	}

	private static void assertGuarded(Method method, String role) {
		PreAuthorize pre = method.getAnnotation(PreAuthorize.class);
		assertTrue(pre != null && pre.value().contains(role), method.getName());
	}
}
