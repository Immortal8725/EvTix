package za.vula.api.privacy;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.organiser.LaunchKit;

class PolishTest {
	@Test
	void popiaRules() {
		assertTrue(ConsentRules.mayMessage(null, true), "own customer, never opted out");
		assertFalse(ConsentRules.mayMessage(null, false), "follower without opt-in");
		assertTrue(ConsentRules.mayMessage("granted", false));
		assertFalse(ConsentRules.mayMessage("withdrawn", true), "STOP always wins");
		assertEquals("settings", ConsentRules.source("bogus"));
	}

	@Test
	@SuppressWarnings("unchecked")
	void campusKitBuildsStudentOnlyDraft() {
		var kit = LaunchKit.find("campus-party").orElseThrow();
		Map<String, Object> b = LaunchKit.eventBody(kit, Map.of("title", "Res Bash", "startDateTime", "2026-11-14T20:00:00+02:00",
				"venueName", "Hall", "venueAddress", "TUT Soshanguve", "city", "Pretoria", "capacity", "300", "campus", "TUT"));
		assertEquals(true, b.get("studentGated"));
		List<Map<String, Object>> types = (List<Map<String, Object>>) b.get("ticketTypes");
		assertEquals(300, types.stream().mapToInt(t -> (Integer) t.get("quantity")).sum());
		assertTrue(types.stream().allMatch(t -> Boolean.TRUE.equals(t.get("studentOnly"))));
		assertEquals("2026-11-15T01:00+02:00", b.get("endDateTime"));
	}

	@Test
	void churchKitHasGroupTicketAndCapacityGuard() {
		var kit = LaunchKit.find("church-conference").orElseThrow();
		assertThrows(za.vula.api.common.ApiException.class, () -> LaunchKit.eventBody(kit, Map.of("startDateTime",
				"2026-11-14T09:00:00+02:00", "capacity", "5")));
		assertTrue(kit.checklist().stream().anyMatch(s -> s.contains("Verified")));
		assertTrue(LaunchKit.find("nope").isEmpty());
	}

	@Test
	void onlyAnonymousBrowsingIsCached() {
		assertTrue(za.vula.api.web.PublicCacheFilterAccess.cacheable("GET", "/api/v1/events", null));
		assertFalse(za.vula.api.web.PublicCacheFilterAccess.cacheable("GET", "/api/v1/events", "Bearer x"));
		assertFalse(za.vula.api.web.PublicCacheFilterAccess.cacheable("GET", "/api/v1/events/1/queue", null));
		assertFalse(za.vula.api.web.PublicCacheFilterAccess.cacheable("POST", "/api/v1/events", null));
	}
}
