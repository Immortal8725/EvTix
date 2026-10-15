package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.Method;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import za.vula.api.campus.CampusPortalController;
import za.vula.api.campus.CampusRules;
import za.vula.api.common.ApiException;
import za.vula.api.security.RoleGrants;

class CampusRulesTest {
	@Test
	void namesAndSlugs() {
		assertEquals("Wits Jazz Society", CampusRules.societyName("  Wits   Jazz Society "));
		assertThrows(ApiException.class, () -> CampusRules.societyName("ab"));
		assertThrows(ApiException.class, () -> CampusRules.societyName("12345"));
		assertThrows(ApiException.class, () -> CampusRules.societyName("x".repeat(81)));
		assertEquals("uct-amapiano-cafe", CampusRules.slug("UCT", "Amapiano Café!"));
		assertEquals("uct-jazz-society", CampusRules.slug("UCT", "UCT Jazz Society"));
		assertThrows(ApiException.class, () -> CampusRules.about("x".repeat(501)));
		assertNull(CampusRules.about("  "));
	}

	@Test
	void onlyVerifiedStudentsOnTheirOwnCampus() {
		assertThrows(ApiException.class, () -> CampusRules.requireStudent(false, "UCT", null));
		assertThrows(ApiException.class, () -> CampusRules.requireStudent(true, "", null));
		assertThrows(ApiException.class, () -> CampusRules.requireStudent(true, "UCT", "Wits"));
		CampusRules.requireStudent(true, "UCT", "uct");
		CampusRules.requireStudent(true, "UCT", null);
	}

	@Test
	void societyStateMachineNeedsReasons() {
		assertEquals("approved", CampusRules.next("pending", "approve"));
		assertEquals("rejected", CampusRules.next("pending", "reject"));
		assertEquals("suspended", CampusRules.next("approved", "suspend"));
		assertEquals("approved", CampusRules.next("suspended", "restore"));
		assertThrows(ApiException.class, () -> CampusRules.next("rejected", "approve"));
		assertThrows(ApiException.class, () -> CampusRules.next("pending", "delete"));
		assertTrue(CampusRules.needsReason("reject"));
		assertTrue(CampusRules.needsReason("suspend"));
		assertFalse(CampusRules.needsReason("approve"));
		assertThrows(ApiException.class, () -> CampusRules.reason("no"));
		assertEquals("Add a constitution", CampusRules.reason(" Add a constitution "));
	}

	@Test
	void campusesComeFromTheDirectory() {
		assertEquals("UCT", CampusRules.campus("uct"));
		assertThrows(ApiException.class, () -> CampusRules.campus("Hogwarts"));
		assertEquals("paused", CampusRules.ambassadorStatus("Paused"));
		assertThrows(ApiException.class, () -> CampusRules.ambassadorStatus("fired"));
	}

	@Test
	void ambassadorIsGrantedNotSelfServed() throws Exception {
		assertTrue(RoleGrants.GRANTABLE.contains("ambassador"));
		assertGuard(CampusPortalController.class.getMethod("ambassador"), "hasRole('AMBASSADOR')");
		assertGuard(CampusPortalController.class.getMethod("endorse", UUID.class), "hasRole('AMBASSADOR')");
		assertGuard(CampusPortalController.class.getMethod("adminList", String.class), "hasRole('ADMIN')");
		assertGuard(CampusPortalController.class.getMethod("decide", UUID.class, String.class, Map.class), "hasRole('ADMIN')");
		assertGuard(CampusPortalController.class.getMethod("ambassadors"), "hasRole('SUPER_ADMIN')");
		assertGuard(CampusPortalController.class.getMethod("assign", UUID.class, Map.class), "hasRole('SUPER_ADMIN')");
	}

	private static void assertGuard(Method m, String expected) {
		PreAuthorize pre = m.getAnnotation(PreAuthorize.class);
		assertNotNull(pre, m.getName());
		assertEquals(expected, pre.value());
	}
}
