package za.vula.api.security;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class SuperAdminSplitTest {
	private static final List<StaffPermission> SUPER_ONLY = List.of(StaffPermission.MANAGE_ADMINS,
			StaffPermission.PLATFORM_SETTINGS, StaffPermission.PAYOUT_APPROVAL, StaffPermission.REFUND_LARGE,
			StaffPermission.FINANCE_REPORTS, StaffPermission.ORGANISER_SUSPEND, StaffPermission.AUDIT_LOG);

	@Test
	void adminCannotUseAnySuperAdminPermission() {
		for (StaffPermission p : SUPER_ONLY) {
			assertTrue(p.superAdminOnly(), p.name());
			assertFalse(AccessPolicy.allows("admin", p), "admin must not have " + p);
			assertTrue(AccessPolicy.allows("super_admin", p), "super admin must have " + p);
		}
	}

	@Test
	void superAdminHasEveryAdminPermission() {
		for (StaffPermission p : StaffPermission.values()) {
			assertTrue(AccessPolicy.allows("super_admin", p), p.name());
		}
		Arrays.stream(StaffPermission.values()).filter(p -> !p.superAdminOnly())
				.forEach(p -> assertTrue(AccessPolicy.allows("admin", p), p.name()));
	}

	@Test
	void otherRolesGetNothing() {
		for (String role : new String[] {"buyer", "organizer", "crew", "vendor", "staff", "scanner", "supervisor", null, "", "ADMINISTRATOR"}) {
			for (StaffPermission p : StaffPermission.values()) {
				assertFalse(AccessPolicy.allows(role, p), role + " " + p);
			}
		}
	}

	@Test
	void requireThrowsForAdminOnSuperEndpoint() {
		AuthUser admin = new AuthUser(java.util.UUID.randomUUID(), "admin", "0825555555", null, null, null);
		assertThrows(RuntimeException.class, () -> AccessPolicy.require(admin, StaffPermission.AUDIT_LOG));
		assertThrows(RuntimeException.class, () -> AccessPolicy.requireSuperAdmin(admin));
		assertDoesNotThrow(() -> AccessPolicy.require(admin, StaffPermission.REFUND_SMALL));
	}

	@Test
	void superAdminTokenCarriesAdminAuthorityButAdminTokenNotSuper() {
		var sup = JwtAuthFilter.authorities("super_admin").stream().map(Object::toString).toList();
		assertTrue(sup.contains("ROLE_SUPER_ADMIN"));
		assertTrue(sup.contains("ROLE_ADMIN"));
		var adm = JwtAuthFilter.authorities("admin").stream().map(Object::toString).toList();
		assertEquals(List.of("ROLE_ADMIN"), adm);
		assertFalse(adm.contains("ROLE_SUPER_ADMIN"));
	}

	@Test
	void superAdminStillCountsAsAdminAndOrganiserForExistingChecks() {
		assertTrue(AccessPolicy.isAdmin("super_admin"));
		assertTrue(AccessPolicy.isOrganiser("super_admin"));
		assertFalse(AccessPolicy.isSuperAdmin("admin"));
	}
}
