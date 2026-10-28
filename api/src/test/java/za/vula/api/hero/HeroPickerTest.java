package za.vula.api.hero;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.Method;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import za.vula.api.admin.AdminController;
import za.vula.api.domain.Event;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.StaffPermission;

class HeroPickerTest {
	static final OffsetDateTime NOW = OffsetDateTime.parse("2026-10-28T12:00:00+02:00");

	static Event ev(String title, int daysAhead) {
		Event e = new Event();
		e.setId(UUID.randomUUID());
		e.setTitle(title);
		e.setVenueName("Lyric Theatre");
		e.setStatus("published");
		e.setCountry("ZA");
		e.setBannerImageUrl("https://cdn.example/p.jpg");
		e.setStartDateTime(NOW.plusDays(daysAhead));
		e.setEndDateTime(NOW.plusDays(daysAhead).plusHours(4));
		return e;
	}

	@Test
	void featuredFirstByRankThenFilledSoonestFirst() {
		Event f2 = ev("Jazz Night", 20); f2.setFeatured(true); f2.setFeaturedRank(2);
		Event f1 = ev("Amapiano Live", 30); f1.setFeatured(true); f1.setFeaturedRank(1);
		Event a = ev("Comedy Show", 3), b = ev("Gospel Fest", 1), c = ev("Book Fair", 2), d = ev("Food Market", 9);
		List<Event> out = HeroPicker.pick(List.of(a, f2, b, f1, c, d), NOW);
		assertEquals(List.of(f1, f2, b, c, a), out);
	}

	@Test
	void excludesPastSoldOutNoPosterForeignTestAndUnpublished() {
		Event past = ev("Old Gig", -2);
		Event sold = ev("Sold Gig", 2); sold.setSoldOut(true);
		Event noPoster = ev("Plain Gig", 2); noPoster.setBannerImageUrl(" ");
		Event foreign = ev("Lagos Gig", 2); foreign.setCountry("NG");
		Event test = ev("Test event", 2);
		Event demo = ev("demo party", 2);
		Event draft = ev("Draft Gig", 2); draft.setStatus("draft");
		Event good = ev("Real Gig", 5);
		assertEquals(List.of(good), HeroPicker.pick(List.of(past, sold, noPoster, foreign, test, demo, draft, good), NOW));
	}

	@Test
	void expiredFeatureIsNotFeaturedAndListCapsAtFive() {
		Event f = ev("Expired Promo", 40); f.setFeatured(true); f.setFeaturedUntil(NOW.minusHours(1));
		assertFalse(HeroPicker.isFeaturedNow(f, NOW));
		List<Event> many = new ArrayList<>();
		for (int i = 1; i <= 8; i++) many.add(ev("Event number " + i, i));
		many.add(f);
		List<Event> out = HeroPicker.pick(many, NOW);
		assertEquals(5, out.size());
		assertFalse(out.contains(f));
		assertTrue(HeroPicker.pick(List.of(), NOW).isEmpty());
	}

	@Test
	void featuringIsSuperAdminOnly() throws Exception {
		assertTrue(StaffPermission.FEATURE_EVENTS.superAdminOnly());
		assertFalse(AccessPolicy.allows("admin", StaffPermission.FEATURE_EVENTS));
		assertFalse(AccessPolicy.allows("organizer", StaffPermission.FEATURE_EVENTS));
		assertTrue(AccessPolicy.allows("super_admin", StaffPermission.FEATURE_EVENTS));
		Method m = AdminController.class.getMethod("feature", UUID.class, java.util.Map.class);
		assertEquals("hasRole('SUPER_ADMIN')", m.getAnnotation(PreAuthorize.class).value());
		var admin = new za.vula.api.security.AuthUser(UUID.randomUUID(), "admin", "0826666666", null, null, null);
		assertThrows(RuntimeException.class, () -> AccessPolicy.require(admin, StaffPermission.FEATURE_EVENTS));
	}
}
