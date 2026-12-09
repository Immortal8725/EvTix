package za.vula.api.follow;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;
import za.vula.api.domain.User;

class ArtistOnboardingTest {
	private final ArtistOnboardingService onboarding = new ArtistOnboardingService(null, null);

	@Test
	void onboardingAndReviewReadsAreNotPublic() {
		assertFalse(HttpAccess.openGet("/api/v1/artists/onboarding"));
		assertFalse(HttpAccess.openGet("/api/v1/admin/artists/onboarding"));
	}

	@Test
	void unregisteredAndInactiveAccountsAreDeniedBeforeDatabaseWork() {
		User unregistered = new User();
		assertEquals(403, assertThrows(ApiException.class, () -> onboarding.mine(unregistered)).getStatus().value());
		User inactive = registered();
		inactive.setActive(false);
		assertEquals(403, assertThrows(ApiException.class,
				() -> onboarding.submit(inactive, "Test artist", null, List.of(), "https://example.com/artist")).getStatus().value());
	}

	@Test
	void applicantCannotReviewAnySubmission() {
		User buyer = registered();
		assertEquals(403, assertThrows(ApiException.class, () -> onboarding.pending(buyer)).getStatus().value());
		assertEquals(403, assertThrows(ApiException.class,
				() -> onboarding.decide(buyer, UUID.randomUUID(), "approve")).getStatus().value());
		assertEquals(List.of("buyer"), buyer.grantedRoles());
	}

	@Test
	void officialEvidenceMustUseHttps() {
		User buyer = registered();
		assertEquals(400, assertThrows(ApiException.class,
				() -> onboarding.submit(buyer, "Test artist", null, List.of(), "http://example.com/artist")).getStatus().value());
	}

	private static User registered() {
		User u = new User();
		u.setId(UUID.randomUUID());
		u.setPhone("+27820000001");
		u.setRegisteredAt(OffsetDateTime.now());
		return u;
	}
}
