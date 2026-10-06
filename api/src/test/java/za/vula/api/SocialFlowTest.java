package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.campus.WhatsAppPolicy;
import za.vula.api.common.ApiException;
import za.vula.api.common.GrowthMath;
import za.vula.api.common.HttpAccess;
import za.vula.api.common.MemoryRules;
import za.vula.api.common.PhoneMask;
import za.vula.api.common.ReturnPath;
import za.vula.api.common.SplitAccess;
import za.vula.api.common.TransferRules;
import za.vula.api.common.WebOrigin;
import za.vula.api.domain.User;
import za.vula.api.organiser.ResaleCode;
import za.vula.api.service.NotifyService;

class SocialFlowTest {
	@Test
	void nextStaysOnThisSite() {
		assertEquals("/events/amapiano", ReturnPath.safe("/events/amapiano"));
		assertEquals("/events/amapiano?qty=2", ReturnPath.safe("/events/amapiano?qty=2"));
		assertEquals("/split/abc", ReturnPath.safe("  /split/abc  "));
		assertEquals("/", ReturnPath.safe(null));
		assertEquals("/", ReturnPath.safe(""));
		assertEquals("/", ReturnPath.safe("https://evil.test/events/amapiano"));
		assertEquals("/", ReturnPath.safe("//evil.test"));
		assertEquals("/", ReturnPath.safe("/\\evil.test"));
		assertEquals("/", ReturnPath.safe("javascript:alert(1)"));
		assertEquals("/", ReturnPath.safe("/%2f%2fevil.test"));
	}

	@Test
	void splitAndStokvelAreMemberOnly() {
		UUID leader = UUID.randomUUID();
		UUID member = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();
		List<UUID> members = List.of(member);
		List<String> phones = List.of("0821111111", "0823333333");

		assertFalse(SplitAccess.canRead(null, leader, members, phones, null));
		assertFalse(SplitAccess.canRead(stranger, leader, members, phones, "0825555555"));
		assertTrue(SplitAccess.canRead(leader, leader, members, phones, "0821111111"));
		assertTrue(SplitAccess.canRead(member, leader, members, phones, "0820000000"));
		assertTrue(SplitAccess.canRead(stranger, leader, List.of(), phones, "0823333333"));

		assertFalse(SplitAccess.canPay(null, leader, member, "0823333333", null));
		assertFalse(SplitAccess.canPay(stranger, leader, member, "0823333333", "0825555555"));
		assertTrue(SplitAccess.canPay(leader, leader, member, "0823333333", "0821111111"));
		assertTrue(SplitAccess.canPay(stranger, leader, null, "0823333333", "0823333333"));
		assertTrue(SplitAccess.canPay(stranger, leader, null, "unassigned", "0825555555"));
		assertFalse(SplitAccess.canPay(stranger, leader, member, "0823333333", "0829999999"));

		assertFalse(HttpAccess.openGet("/api/v1/split/" + UUID.randomUUID()));
		assertFalse(HttpAccess.openGet("/api/v1/stokvels/" + UUID.randomUUID()));
		assertFalse(HttpAccess.openGet("/api/v1/group-bookings/" + UUID.randomUUID()));
		assertTrue(HttpAccess.openGet("/api/v1/stokvels"));
		assertTrue(HttpAccess.openGet("/api/v1/events/amapiano"));
		for (String pattern : HttpAccess.PUBLIC_GET) {
			assertFalse(pattern.contains("split"), pattern);
			assertFalse(pattern.contains("stokvel"), pattern);
		}
	}

	@Test
	void phonesAreMaskedUnlessYouLead() {
		assertEquals("082•••3333", PhoneMask.mask("0823333333"));
		assertEquals("082•••3333", PhoneMask.mask("+27823333333"));
		assertEquals("Open seat", PhoneMask.mask("unassigned"));
		assertEquals("0823333333", PhoneMask.show("0823333333", true));
		assertEquals("082•••3333", PhoneMask.show("0823333333", false));
	}

	@Test
	void invitesUseAnAbsoluteUrlAndTheOptInGate() {
		assertEquals("https://azantix.co.za/events/night", WebOrigin.join(null, "/events/night"));
		String url = WebOrigin.join(WebOrigin.DEFAULT, "/split/" + UUID.randomUUID());
		assertTrue(url.startsWith("https://azantix.co.za/split/"));
		assertFalse(url.contains("/split//"));

		User optedOut = new User();
		optedOut.setWhatsappOptIn(false);
		User optedIn = new User();
		optedIn.setWhatsappOptIn(true);
		assertFalse(NotifyService.deliverOnWhatsApp(null));
		assertFalse(NotifyService.deliverOnWhatsApp(optedOut));
		assertTrue(NotifyService.deliverOnWhatsApp(optedIn));
		assertFalse(WhatsAppPolicy.outbound(false));
		assertTrue(WhatsAppPolicy.outbound(true));
		assertFalse(WhatsAppPolicy.nearbyBlast());
	}

	@Test
	void ticketGiftIsOneTimeAndInsideTheResaleCap() {
		BigDecimal cap = GrowthMath.maxAsk(new BigDecimal("350.00"), new BigDecimal("1.10"));
		TransferRules.assertWithinCap(BigDecimal.ZERO, cap);
		ApiException over = assertThrows(ApiException.class,
				() -> TransferRules.assertWithinCap(new BigDecimal("400.00"), cap));
		assertEquals(400, over.getStatus().value());
		assertTrue(TransferRules.claimable("open"));
		assertFalse(TransferRules.claimable("claimed"));
		assertFalse(TransferRules.claimable(null));
		ResaleCode.Pass pass = ResaleCode.reissue("old-seed", "new-seed");
		assertEquals("old-seed", pass.retiredSeed());
		assertEquals("new-seed", pass.liveSeed());
		assertThrows(IllegalArgumentException.class, () -> ResaleCode.reissue("same", "same"));
	}

	@Test
	void memoryBoxHidesNamesAndRemotePhotos() {
		assertEquals("Thabo", MemoryRules.publicLabel("Thabo"));
		assertEquals("Thabo", MemoryRules.publicLabel("Thabo Mokoena"));
		assertEquals("", MemoryRules.publicLabel(null));
		assertEquals("", MemoryRules.publicLabel("  "));
		assertEquals("pending", MemoryRules.initialStatus(true));
		assertEquals("approved", MemoryRules.initialStatus(false));
		assertTrue(MemoryRules.minors("none"));
		assertTrue(MemoryRules.minors("all ages"));
		assertFalse(MemoryRules.minors("18+"));
		assertThrows(ApiException.class, () -> MemoryRules.rejectRemote("https://images.unsplash.com/photo"));
		assertThrows(ApiException.class, () -> MemoryRules.requireConsent(false));
		MemoryRules.requireConsent(true);
		MemoryRules.rejectRemote(null);
	}

	@Test
	void palettePairsMeetWcagAa() {
		assertTrue(contrast(0xF6EFE3, 0x0C0906) >= 7);
		assertTrue(contrast(0xF07A45, 0x0C0906) >= 7);
		assertTrue(contrast(0x0C0906, 0xF07A45) >= 4.5);
		assertTrue(contrast(0x0C0906, 0xFF8C5A) >= 4.5);
		assertTrue(contrast(0xFF6B5E, 0x0C0906) >= 4.5);
		assertTrue(contrast(0xB42318, 0xF6EFE3) >= 4.5);
		assertTrue(contrast(0xFFFFFF, 0xB42318) >= 4.5);
		assertTrue(contrast(0x5CC98D, 0x0C0906) >= 4.5);
		assertTrue(contrast(0x24563B, 0xF6EFE3) >= 4.5);
		assertTrue(contrast(0xF3D27A, 0x0C0906) >= 7);
		assertTrue(contrast(0xD9CBB6, 0x0C0906) >= 4.5);
		assertTrue(contrast(0xD9CBB6, 0x1A140E) >= 4.5);
		assertTrue(contrast(0xF6EFE3, 0x1A140E) >= 4.5);
		assertTrue(contrast(0xE4B93B, 0x0C0906) >= 4.5);
		assertTrue(contrast(0x0C0906, 0xE4B93B) >= 4.5);
		assertTrue(contrast(0x7A5C0E, 0xF6EFE3) >= 4.5);
		assertTrue(contrast(0x0C0906, 0x25D366) >= 4.5);
		assertTrue(contrast(0x75664F, 0x0C0906) >= 3);
		assertTrue(contrast(0x9C2A10, 0xD9D0C1) >= 4.5);
		assertTrue(contrast(0x0C0906, 0xD9D0C1) >= 4.5);
	}

	private static double contrast(int fg, int bg) {
		double lighter = Math.max(lum(fg), lum(bg));
		double darker = Math.min(lum(fg), lum(bg));
		return (lighter + 0.05) / (darker + 0.05);
	}

	private static double lum(int rgb) {
		double r = channel((rgb >> 16) & 0xFF);
		double g = channel((rgb >> 8) & 0xFF);
		double b = channel(rgb & 0xFF);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}

	private static double channel(int value) {
		double c = value / 255d;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	}
}
