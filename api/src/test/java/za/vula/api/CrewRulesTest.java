package za.vula.api;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.CrewRules;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CrewRulesTest {
	@Test
	void rolesAndShiftsMatchTheFloor() {
		assertEquals(List.of("sound", "security", "bar", "lighting", "doors"), CrewRules.ROLES.subList(0, 5));
		assertTrue(CrewRules.ROLES.containsAll(List.of("photographer", "videographer", "camera", "dj", "mc", "medic", "makeup")));
		assertEquals("sound", CrewRules.role("Sound"));
		assertEquals("doors", CrewRules.role(" doors "));
		assertEquals("load-in", CrewRules.shift("Load-in"));
		assertEquals("doors", CrewRules.shift("Doors"));
		assertThrows(ApiException.class, () -> CrewRules.role("vendor"));
		assertThrows(ApiException.class, () -> CrewRules.shift("afterparty"));
	}

	@Test
	void aPersonJoinsWithOneOrMoreRoles() {
		assertEquals(List.of("sound", "doors"), CrewRules.rolesOf("Sound, doors"));
		assertEquals(List.of("bar"), CrewRules.rolesOf(List.of("bar", "bar")));
		assertEquals("sound,lighting", CrewRules.joinRoles(CrewRules.rolesOf(List.of("sound", "lighting"))));
		ApiException empty = assertThrows(ApiException.class, () -> CrewRules.rolesOf(""));
		assertEquals("Pick at least one role", empty.getMessage());
	}

	@Test
	void bidNeedsRandsAndInterestDoesNot() {
		assertEquals(new BigDecimal("900.00"), CrewRules.responseAmount("bid", "900"));
		assertEquals(new BigDecimal("2000.00"), CrewRules.requiredRate(new BigDecimal("2000")));
		assertNull(CrewRules.responseAmount("interest", "900"));
		assertNull(CrewRules.optionalRate(""));
		ApiException missing = assertThrows(ApiException.class, () -> CrewRules.responseAmount("bid", null));
		assertEquals("Add a rand rate", missing.getMessage());
		assertThrows(ApiException.class, () -> CrewRules.responseAmount("bid", "0"));
		assertThrows(ApiException.class, () -> CrewRules.optionalRate("lots"));
	}

	@Test
	void headcountFillsTheCall() {
		assertEquals(1, CrewRules.headcount(null));
		assertEquals(4, CrewRules.headcount("4"));
		assertEquals("open", CrewRules.statusFor(4, 3));
		assertEquals("filled", CrewRules.statusFor(4, 4));
		assertEquals("filled", CrewRules.statusFor(1, 2));
		assertThrows(ApiException.class, () -> CrewRules.headcount("0"));
		assertThrows(ApiException.class, () -> CrewRules.headcount("41"));
	}

	@Test
	void rosterMembershipAndRoleAreChecked() {
		CrewRules.requireRoster(true);
		CrewRules.requireOrganiser(true);
		CrewRules.holdsRole(List.of("security", "doors"), "doors");
		ApiException buyer = assertThrows(ApiException.class, () -> CrewRules.requireRoster(false));
		assertEquals(403, buyer.getStatus().value());
		assertEquals("Register as Azantix crew first", buyer.getMessage());
		ApiException stranger = assertThrows(ApiException.class, () -> CrewRules.requireOrganiser(false));
		assertEquals("Organiser only", stranger.getMessage());
		ApiException wrongRole = assertThrows(ApiException.class, () -> CrewRules.holdsRole(List.of("bar"), "sound"));
		assertEquals("Your Azantix roles do not include Sound", wrongRole.getMessage());
	}

	@Test
	void joiningTheRosterKeepsOrganiserVendorAndGateApart() {
		assertEquals("crew", CrewRules.accountRoleAfterJoin("buyer"));
		assertEquals("crew", CrewRules.accountRoleAfterJoin(null));
		assertEquals("organizer", CrewRules.accountRoleAfterJoin("organizer"));
		assertEquals("vendor", CrewRules.accountRoleAfterJoin("vendor"));
		assertEquals("admin", CrewRules.accountRoleAfterJoin("admin"));
		ApiException gate = assertThrows(ApiException.class, () -> CrewRules.accountRoleAfterJoin("scanner"));
		assertEquals("Gate accounts stay on the gate", gate.getMessage());
		assertThrows(ApiException.class, () -> CrewRules.accountRoleAfterJoin("staff"));
		assertThrows(ApiException.class, () -> CrewRules.accountRoleAfterJoin("supervisor"));
		ApiException session = assertThrows(ApiException.class, () -> CrewRules.rejectGate(true));
		assertEquals("Gate sessions stay on the gate", session.getMessage());
		CrewRules.rejectGate(false);
	}
}
