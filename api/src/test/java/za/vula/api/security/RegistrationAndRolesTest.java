package za.vula.api.security;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;

class RegistrationAndRolesTest {
	@Test
	void everyoneKeepsBuyerAndRolesAreOrdered() {
		assertEquals(List.of("buyer"), RoleGrants.split(null));
		assertEquals(List.of("buyer", "organizer", "admin"), RoleGrants.split("admin,organiser,buyer"));
		assertEquals("buyer", RoleGrants.revoke("buyer", "buyer"));
		assertEquals("buyer,crew", RoleGrants.revoke("crew,admin", "admin"));
	}

	@Test
	void activeRoleMustBeGranted() {
		User u = new User();
		assertEquals("buyer", u.getRole());
		ApiException e = assertThrows(ApiException.class, () -> u.setRole("admin"));
		assertTrue(e.getMessage().contains("not been granted"));
		u.grantRole("organizer");
		u.setRole("organiser");
		assertEquals("organizer", u.getRole());
		u.revokeRole("organizer");
		assertEquals("buyer", u.getRole(), "revoking the active role drops back to buyer");
		assertEquals(List.of("buyer"), u.grantedRoles());
	}

	@Test
	void onlyKnownRolesCanBeRequestedOrGranted() {
		assertEquals("organizer", RoleGrants.requestable("Organiser"));
		assertEquals("super_admin", RoleGrants.requestable("super admin"));
		assertThrows(ApiException.class, () -> RoleGrants.requestable("buyer"));
		assertThrows(ApiException.class, () -> RoleGrants.requestable("god"));
	}

	@Test
	void fullNameIsRequiredAndSplit() {
		var n = Registration.fullName("  Sandile   Bramwell Munyadziwa ");
		assertEquals("Sandile Bramwell", n.first());
		assertEquals("Munyadziwa", n.last());
		assertThrows(ApiException.class, () -> Registration.fullName("Sandile"));
		assertThrows(ApiException.class, () -> Registration.fullName(""));
		assertThrows(ApiException.class, () -> Registration.fullName("Robert'); DROP TABLE users;--"));
		var t = Registration.fullName("Thandi O'Neil-Dlamini");
		assertEquals("Thandi", t.first());
		assertEquals("O'Neil-Dlamini", t.last());
	}

	@Test
	void emailAndIdAreOptionalButValidated() {
		assertNull(Registration.email(" "));
		assertEquals("sandile@azantix.co.za", Registration.email("Sandile@Azantix.co.za"));
		assertThrows(ApiException.class, () -> Registration.email("not-an-email"));
		assertNull(Registration.idNumber(null));
		assertEquals("8001015009087", Registration.idNumber("800101 5009 087"));
		assertThrows(ApiException.class, () -> Registration.idNumber("8001015009088"));
		assertEquals("A12345678", Registration.idNumber("a12345678"));
	}

	@Test
	void idNumbersAreEncryptedAtRest() {
		PiiCipher c = new PiiCipher("test-secret");
		String stored = c.encrypt("8001015009087");
		assertFalse(stored.contains("8001015009087"));
		assertNotEquals(stored, c.encrypt("8001015009087"), "random IV per value");
		assertEquals("8001015009087", c.decrypt(stored));
		assertThrows(IllegalStateException.class, () -> new PiiCipher("other").decrypt(stored));
		assertEquals("•••087", PiiCipher.hint("8001015009087"));
	}

	@Test
	void passcodeRulesAndLockout() {
		assertEquals("482913", PasscodePolicy.validate("482913"));
		for (String bad : new String[] {"12345", "1234567", "abcdef", "000000", "123456", "999999", null}) {
			assertThrows(ApiException.class, () -> PasscodePolicy.validate(bad), String.valueOf(bad));
		}
		OffsetDateTime now = OffsetDateTime.now();
		assertNull(PasscodePolicy.lockAfter(4, now));
		OffsetDateTime until = PasscodePolicy.lockAfter(5, now);
		assertEquals(now.plusMinutes(30), until);
		assertTrue(PasscodePolicy.locked(until, now.plusMinutes(29)));
		assertFalse(PasscodePolicy.locked(until, now.plusMinutes(31)));
	}

	@Test
	void migrationKeepsExistingRolesAndAddsBuyer() throws Exception {
		String sql = new String(getClass().getResourceAsStream("/db/migration/V11__registration_and_roles.sql").readAllBytes());
		assertTrue(sql.contains("role || ',buyer'"));
		assertTrue(sql.contains("CREATE TABLE role_requests"));
	}
}
