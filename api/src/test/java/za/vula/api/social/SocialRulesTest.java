package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;

class SocialRulesTest {
	@Test
	void normalizesAndValidatesHandles() {
		assertEquals("sandile_za", SocialRules.validateHandle("@Sandile_ZA"));
		assertEquals("lebo.m99", SocialRules.validateHandle("  @@lebo.m99 "));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle("ab"));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle(".leading"));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle("double..dot"));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle("bad space"));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle("admin"));
		assertThrows(ApiException.class, () -> SocialRules.validateHandle("azantix"));
	}

	@Test
	void generatesDefaultHandlesSafely() {
		assertEquals("thabo_mokoena", SocialRules.defaultHandleBase("Thabo", "Mokoena", "t@example.com"));
		assertEquals("lerato", SocialRules.defaultHandleBase(null, null, "lerato@tut4life.ac.za"));
		assertEquals("member", SocialRules.defaultHandleBase("", "", ""));
		assertEquals("admin_za", SocialRules.defaultHandleBase("Admin", "", ""));
	}

	@Test
	void validatesBioAndDisplayNameAndAvatar() {
		assertEquals("Sandile M", SocialRules.validateDisplayName("  Sandile   M "));
		assertThrows(ApiException.class, () -> SocialRules.validateDisplayName("   "));
		assertEquals("Pretoria Amapiano & tech", SocialRules.validateBio(" Pretoria Amapiano & tech "));
		assertThrows(ApiException.class, () -> SocialRules.validateBio("a".repeat(201)));

		assertNull(SocialRules.validateAvatarUrl("  "));
		assertEquals("https://cdn.example.com/a.jpg", SocialRules.validateAvatarUrl("https://cdn.example.com/a.jpg"));
		assertEquals("data:image/jpeg;base64,AAAA", SocialRules.validateAvatarUrl("data:image/jpeg;base64,AAAA"));
		assertThrows(ApiException.class, () -> SocialRules.validateAvatarUrl("http://insecure.example.com/a.jpg"));
		assertThrows(ApiException.class, () -> SocialRules.validateAvatarUrl("data:image/svg+xml;base64,AAAA"));
		assertThrows(ApiException.class, () -> SocialRules.validateAvatarUrl("javascript:alert(1)"));
	}

	@Test
	void followStatusAndMutualFriendsAndPrivacyRules() {
		assertEquals("ACCEPTED", SocialRules.initialFollowStatus(false, null));
		assertEquals("PENDING", SocialRules.initialFollowStatus(true, null));
		assertEquals("ACCEPTED", SocialRules.initialFollowStatus(true, "ACCEPTED"));

		assertTrue(SocialRules.isFriend("ACCEPTED", "ACCEPTED"));
		assertFalse(SocialRules.isFriend("ACCEPTED", "PENDING"));
		assertFalse(SocialRules.isFriend("PENDING", "ACCEPTED"));
		assertFalse(SocialRules.isFriend("NONE", "ACCEPTED"));

		assertTrue(SocialRules.canViewPrivateLists(false, false, "NONE"));
		assertTrue(SocialRules.canViewPrivateLists(true, true, "NONE"));
		assertTrue(SocialRules.canViewPrivateLists(true, false, "ACCEPTED"));
		assertFalse(SocialRules.canViewPrivateLists(true, false, "PENDING"));
		assertFalse(SocialRules.canViewPrivateLists(true, false, "NONE"));
	}

	@Test
	void publicUserEndpointsAreOpenForGet() {
		assertTrue(HttpAccess.openGet("/api/v1/users/search"));
		assertTrue(HttpAccess.openGet("/api/v1/users/sandile_za"));
		assertTrue(HttpAccess.openGet("/api/v1/users/sandile_za/followers"));
		assertTrue(HttpAccess.openGet("/api/v1/users/sandile_za/following"));
		assertFalse(HttpAccess.openGet("/api/v1/me/profile"));
		assertFalse(HttpAccess.openGet("/api/v1/me/follow-requests"));
	}
}
