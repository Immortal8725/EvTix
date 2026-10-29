package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.assistant.AssistantRules;
import za.vula.api.assistant.LlmProvider;
import za.vula.api.campus.CampusHubRules;
import za.vula.api.campus.SocietyProfile;
import za.vula.api.common.ApiException;

class SmartCampusTest {
	private static List<BigDecimal> rands(int... xs) {
		return java.util.Arrays.stream(xs).mapToObj(BigDecimal::valueOf).toList();
	}

	@Test
	void priceUsesMedianOfComparables() {
		var s = AssistantRules.price(rands(100, 150, 200, 250, 300), false);
		assertEquals(0, s.suggested().compareTo(BigDecimal.valueOf(200)));
		assertEquals(5, s.comparables());
		assertTrue(s.low().compareTo(s.suggested()) <= 0 && s.high().compareTo(s.suggested()) >= 0);
	}

	@Test
	void priceStudentDiscountAndFriendlyRounding() {
		var s = AssistantRules.price(rands(80, 90, 100), true);
		assertEquals(0, s.suggested().compareTo(BigDecimal.valueOf(55)));
		assertEquals(0, s.suggested().remainder(BigDecimal.valueOf(5)).signum());
	}

	@Test
	void priceWithoutComparablesFallsBack() {
		var s = AssistantRules.price(List.of(), false);
		assertEquals(0, s.comparables());
		assertEquals(0, s.suggested().compareTo(BigDecimal.valueOf(150)));
	}

	@Test
	void forecastSellsOutWhenFast() {
		LocalDate today = LocalDate.of(2026, 11, 1);
		var f = AssistantRules.forecast(400, 500, today.minusDays(10), today, today.plusDays(10), 300);
		assertNotNull(f.sellOutInDays());
		assertEquals(500, f.projected());
		assertTrue(f.outlook().startsWith("On track"));
	}

	@Test
	void forecastSlowGetsEarlyBirdTip() {
		LocalDate today = LocalDate.of(2026, 11, 1);
		var f = AssistantRules.forecast(10, 1000, today.minusDays(10), today, today.plusDays(30), 2);
		assertTrue(f.outlook().startsWith("Slow"));
		var tips = AssistantRules.promoTips(f, 30, false, true, 0, false);
		assertTrue(tips.stream().anyMatch(t -> t.contains("Early Bird")));
		assertTrue(tips.size() <= 4);
	}

	@Test
	void forecastSoldOut() {
		LocalDate today = LocalDate.of(2026, 11, 1);
		assertEquals("Sold out", AssistantRules.forecast(200, 200, today.minusDays(3), today, today.plusDays(3), 50).outlook());
	}

	@Test
	void copyFallbackIsDeterministicAndHonest() {
		var d = new AssistantRules.Draft("Yano Fridays", "amapiano", "Soweto", "Maponya Mall", "Fri 14 Nov", "DJ Maphorisa", null);
		assertEquals(AssistantRules.description(d), AssistantRules.description(d));
		assertTrue(AssistantRules.description(d).contains("DJ Maphorisa"));
		assertEquals("YANO FRIDAYS", AssistantRules.posterLines(d).get(0));
		assertNull(new LlmProvider.None().complete("s", "u"));
		assertFalse(AssistantRules.acceptable("short"));
		assertFalse(AssistantRules.acceptable("As an AI language model I cannot write this event description for you today."));
		assertTrue(AssistantRules.acceptable("A great night of amapiano in Soweto with friends, food and dancing until late."));
	}

	@Test
	void campusHubMatching() {
		assertEquals("Wits", CampusHubRules.campus("wits").orElseThrow());
		assertTrue(CampusHubRules.campus("nowhere").isEmpty());
		assertTrue(CampusHubRules.faith("Gospel", "Night"));
		assertTrue(CampusHubRules.faith("music", "Friday Worship Night"));
		assertFalse(CampusHubRules.faith("music", "Churchill quiz"));
		assertTrue(CampusHubRules.free(BigDecimal.ZERO));
		assertEquals("/checkin/abc", CampusHubRules.attendanceLink("abc"));
	}

	@Test
	void societyRolesAndProfile() {
		assertTrue(SocietyProfile.canManage("lead"));
		assertTrue(SocietyProfile.canManage("admin"));
		assertFalse(SocietyProfile.canManage("member"));
		assertFalse(SocietyProfile.canManage(null));
		var ok = SocietyProfile.clean(Map.of("kind", "Church", "instagram", "@wits_scf", "whatsappUrl", "https://chat.whatsapp.com/abc"));
		assertEquals("church", ok.get("kind"));
		assertEquals("wits_scf", ok.get("instagram"));
		assertThrows(ApiException.class, () -> SocietyProfile.clean(Map.of("kind", "cult")));
		assertThrows(ApiException.class, () -> SocietyProfile.clean(Map.of("website", "http://x.co")));
		assertThrows(ApiException.class, () -> SocietyProfile.clean(Map.of("whatsappUrl", "https://evil.example/x")));
	}
}
