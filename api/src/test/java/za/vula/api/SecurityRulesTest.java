package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import za.vula.api.common.ApiException;
import za.vula.api.payments.PaymentGateway;
import za.vula.api.payments.SandboxPay;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.security.OtpPolicy;
import za.vula.api.web.ApiController;
import za.vula.api.web.EcosystemController;

class SecurityRulesTest {
	private static AuthUser user(String role) {
		return new AuthUser(UUID.randomUUID(), role, "0822222222", null, null, null);
	}

	@Test
	void otpExpiresAndIsRateLimited() {
		OffsetDateTime now = OffsetDateTime.now();
		OtpPolicy.assertUsable(now.plusMinutes(5), 0, now);
		ApiException expired = assertThrows(ApiException.class,
				() -> OtpPolicy.assertUsable(now.minusSeconds(1), 0, now));
		assertEquals(401, expired.getStatus().value());

		ApiException gap = assertThrows(ApiException.class, () -> OtpPolicy.assertCanRequest(1, 1));
		assertEquals(429, gap.getStatus().value());
		assertThrows(ApiException.class, () -> OtpPolicy.assertCanRequest(0, OtpPolicy.MAX_REQUESTS));
		OtpPolicy.assertCanRequest(0, OtpPolicy.MAX_REQUESTS - 1);

		assertThrows(ApiException.class, () -> OtpPolicy.assertNotLocked(OtpPolicy.MAX_ATTEMPTS, now.minusMinutes(10), now));
		OtpPolicy.assertNotLocked(OtpPolicy.MAX_ATTEMPTS, now.minus(OtpPolicy.LOCKOUT).minusMinutes(1), now);
		ApiException locked = assertThrows(ApiException.class,
				() -> OtpPolicy.assertUsable(now.plusMinutes(2), OtpPolicy.MAX_ATTEMPTS, now));
		assertEquals(403, locked.getStatus().value());
	}

	@Test
	void otpIsNotASharedDemoCodeAndIsNotLogged() {
		var encoder = new BCryptPasswordEncoder();
		String code = "482913";
		String hash = encoder.encode(code);
		assertTrue(OtpPolicy.matches(encoder, code, hash));
		assertFalse(OtpPolicy.matches(encoder, "123456", hash));
		assertTrue(OtpPolicy.newCode().matches("\\d{6}"));

		String notice = OtpPolicy.deliveryNotice();
		assertFalse(notice.contains(code));
		assertFalse(notice.matches(".*\\d{6}.*"));
		OtpPolicy.assertNotLogged(notice, code);
		assertThrows(IllegalStateException.class, () -> OtpPolicy.assertNotLogged("code " + code, code));

		Map<String, Object> res = OtpPolicy.publicResponse("0822222222");
		assertFalse(res.containsKey("demoOtp"));
		assertFalse(res.containsKey("hint"));
		assertFalse(res.values().stream().anyMatch(v -> String.valueOf(v).contains("123456")));
	}

	@Test
	void sandboxCompleteCannotMarkAnOrderPaid() {
		ApiException ex = assertThrows(ApiException.class, () -> new PaymentGateway(null, null, null, null, null, null)
				.demoComplete(Map.of("orderId", UUID.randomUUID().toString(), "success", true)));
		assertEquals(403, ex.getStatus().value());
		assertEquals(SandboxPay.refused().getMessage(), ex.getMessage());

		ApiException resale = assertThrows(ApiException.class, () -> new PaymentGateway(null, null, null, null, null, null)
				.demoComplete(Map.of("listingId", UUID.randomUUID().toString(), "success", true)));
		assertEquals(403, resale.getStatus().value());
	}

	@Test
	void onlyGateStaffCanScanOrDownloadTheSigningSecret() {
		AuthUser buyer = user("buyer");
		AuthUser admin = user("admin");
		AuthUser organiser = user("organizer");
		UUID eventId = UUID.randomUUID();
		AuthUser scanner = new AuthUser(UUID.randomUUID(), "scanner", "0823333333", UUID.randomUUID(), eventId, "Main");
		AuthUser otherGate = new AuthUser(UUID.randomUUID(), "supervisor", "0823333333", UUID.randomUUID(),
				UUID.randomUUID(), "VIP");

		for (AuthUser denied : new AuthUser[] { buyer, admin, organiser, user("vendor"), user(null) }) {
			assertThrows(ApiException.class, () -> AccessPolicy.requireGateStaff(denied));
			assertThrows(ApiException.class, () -> AccessPolicy.requireScanCache(denied, eventId));
		}
		AccessPolicy.requireGateStaff(scanner);
		AccessPolicy.requireGateStaff(user("staff"));
		AccessPolicy.requireScanCache(scanner, eventId);
		assertThrows(ApiException.class, () -> AccessPolicy.requireScanCache(scanner, UUID.randomUUID()));
		assertThrows(ApiException.class, () -> AccessPolicy.requireScanCache(otherGate, eventId));
		assertThrows(ApiException.class, () -> AccessPolicy.requireScanCache(
				new AuthUser(UUID.randomUUID(), "scanner", "0823333333", UUID.randomUUID(), null, "Main"), eventId));
	}

	@Test
	void adminScanAndOrganiserActionsRejectTheWrongRole() {
		AuthUser buyer = user("buyer");
		AuthUser admin = user("admin");
		AuthUser organiser = user("organizer");
		AuthUser scanner = user("scanner");

		assertThrows(ApiException.class, () -> AccessPolicy.requireAdmin(buyer));
		assertThrows(ApiException.class, () -> AccessPolicy.requireAdmin(organiser));
		assertThrows(ApiException.class, () -> AccessPolicy.requireAdmin(scanner));
		AccessPolicy.requireAdmin(admin);

		assertThrows(ApiException.class, () -> AccessPolicy.requireOrganiser(buyer));
		assertThrows(ApiException.class, () -> AccessPolicy.requireOrganiser(scanner));
		AccessPolicy.requireOrganiser(organiser);
		AccessPolicy.requireOrganiser(user("organiser"));
		AccessPolicy.requireOrganiser(admin);

		assertFalse(AccessPolicy.isGateStaff("buyer"));
		assertFalse(AccessPolicy.isAdmin("scanner"));
		assertTrue(AccessPolicy.isOrganiser("organizer"));
	}

	@Test
	void springMethodSecurityIsWiredToThoseActions() throws Exception {
		assertGuarded(ApiController.class.getMethod("validate", Map.class), "SCANNER");
		assertGuarded(ApiController.class.getMethod("cache", UUID.class), "SCANNER");
		assertGuarded(ApiController.class.getMethod("sync", Map.class), "SCANNER");
		assertGuarded(ApiController.class.getMethod("pending"), "ADMIN");
		assertGuarded(ApiController.class.getMethod("approve", UUID.class), "ADMIN");
		assertGuarded(ApiController.class.getMethod("reject", UUID.class, Map.class), "ADMIN");
		assertGuarded(ApiController.class.getMethod("create", Map.class), "ORGANIZER");
		assertGuarded(ApiController.class.getMethod("addStaff", UUID.class, Map.class), "ORGANIZER");
		assertGuarded(ApiController.class.getMethod("createPromo", Map.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("nfc", Map.class), "SCANNER");
		assertGuarded(EcosystemController.class.getMethod("meshPull", UUID.class), "SCANNER");
		assertGuarded(EcosystemController.class.getMethod("meshPush", Map.class), "SCANNER");
		assertGuarded(EcosystemController.class.getMethod("postJob", Map.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("award", UUID.class, UUID.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("release", UUID.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("applyPrice", UUID.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("advance"), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("memoryQueue", UUID.class), "ORGANIZER");
		assertGuarded(EcosystemController.class.getMethod("moderateMemory", UUID.class, UUID.class, Map.class), "ORGANIZER");
		assertGuarded(ApiController.class.getMethod("createLink", UUID.class, Map.class), "ORGANIZER");
		assertGuarded(ApiController.class.getMethod("links", UUID.class), "ORGANIZER");
	}

	private static void assertGuarded(Method method, String role) {
		PreAuthorize pre = method.getAnnotation(PreAuthorize.class);
		assertTrue(pre != null && pre.value().contains(role), method.getName());
	}
}
