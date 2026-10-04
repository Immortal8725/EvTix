package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.campus.ActivityMatch;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.CampusMail;
import za.vula.api.campus.GeoNotice;
import za.vula.api.campus.OrderTotals;
import za.vula.api.campus.UniversityDirectory;
import za.vula.api.campus.WhatsAppPolicy;
import za.vula.api.domain.User;
import za.vula.api.payments.PaymentCheckout;
import za.vula.api.payments.PaymentRail;
import za.vula.api.payments.PaymentRails;

class ProductRulesTest {
	@Test
	void railsFollowTheEventCountry() {
		assertEquals(PaymentRails.SOUTH_AFRICA, PaymentRails.forCountry("ZA"));
		assertTrue(PaymentRails.allows("card", "ZA"));
		assertTrue(PaymentRails.allows("capitec", "ZA"));
		assertTrue(PaymentRails.allows("eft", "ZA"));
		assertTrue(PaymentRails.allows("snapscan", "ZA"));
		assertTrue(PaymentRails.allows("voucher", "ZA"));
		assertFalse(PaymentRails.allows("paystack", "ZA"));
		assertFalse(PaymentRails.allows("mpesa", "ZA"));
		assertFalse(PaymentRails.forCountry("ZA").contains("payjustnow"));

		assertEquals(PaymentRails.NIGERIA, PaymentRails.forCountry("NG"));
		assertTrue(PaymentRails.allows("paystack", "NG"));
		assertFalse(PaymentRails.allows("card", "NG"));
		assertFalse(PaymentRails.allows("mpesa", "NG"));

		assertEquals(PaymentRails.KENYA, PaymentRails.forCountry("KE"));
		assertTrue(PaymentRails.allows("mpesa", "KE"));
		assertFalse(PaymentRails.allows("paystack", "KE"));
		assertFalse(PaymentRails.allows("eft", "KE"));

		assertEquals("ZAR", PaymentRails.currency("ZA"));
		assertEquals("NGN", PaymentRails.currency("NG"));
		assertEquals("KES", PaymentRails.currency("KE"));
		assertEquals("CAPITECPAY", PaymentRails.peachBrand("capitec"));
		assertEquals("ONEVOUCHER", PaymentRails.peachBrand("voucher"));
	}

	@Test
	void missingKeysLeaveTheOrderUnpaid() {
		Map<String, Object> out = PaymentCheckout.unconfigured(UUID.randomUUID(), PaymentRail.PEACH);
		assertEquals(false, out.get("configured"));
		assertEquals(false, out.get("live"));
		assertEquals(false, out.get("paid"));
		assertEquals("unpaid", out.get("status"));
		assertTrue(String.valueOf(out.get("message")).toLowerCase().contains("not configured"));
		assertFalse(String.valueOf(out.get("checkoutUrl")).contains("complete"));
		assertFalse(String.valueOf(out.get("checkoutUrl")).contains("DEMO"));
		assertFalse(out.containsKey("providerRef"));
	}

	@Test
	void campusEmailMustBeARealUniversityDomain() {
		assertEquals("Wits", UniversityDirectory.requireCampus("student@students.wits.ac.za"));
		assertEquals("UCT", UniversityDirectory.campusOf("a@myuct.ac.za").orElseThrow());
		assertEquals("UP", UniversityDirectory.campusOf("a@tuks.co.za").orElseThrow());
		assertTrue(UniversityDirectory.campusOf("person@gmail.com").isEmpty());
		assertTrue(UniversityDirectory.campusOf("person@unknown.ac.za").isEmpty());
		assertTrue(UniversityDirectory.knownName("Stellenbosch"));
		assertFalse(UniversityDirectory.knownName("SA campus"));
		assertThrows(RuntimeException.class, () -> UniversityDirectory.requireCampus("person@gmail.com"));
	}

	@Test
	void campusCodesExpireAndAreNotLogged() {
		String code = "482913";
		String notice = CampusMail.notice();
		assertFalse(notice.contains(code));
		assertFalse(notice.matches(".*\\d{6}.*"));
		CampusMail.assertNotLogged(notice, code);
		assertThrows(IllegalStateException.class, () -> CampusMail.assertNotLogged("code " + code, code));
		assertFalse(CampusMail.notConfigured().matches(".*\\d{6}.*"));
	}

	@Test
	void campusOnlyEventsStayHiddenAndTheBuyerRoleStays() {
		assertTrue(CampusAccess.visible(false, "Wits", false, null));
		assertFalse(CampusAccess.visible(true, "Wits", false, null));
		assertFalse(CampusAccess.visible(true, "Wits", true, "UCT"));
		assertTrue(CampusAccess.visible(true, "Wits", true, "wits"));
		assertEquals("buyer", CampusAccess.roleAfterVerify("buyer"));
		assertEquals("buyer", CampusAccess.roleAfterVerify("student"));
		assertEquals("organizer", CampusAccess.roleAfterVerify("organizer"));
	}

	@Test
	void nearbyActivitiesMatchTheCityTheySet() {
		assertTrue(ActivityMatch.sameCity("Cape Town", "cape town"));
		assertFalse(ActivityMatch.sameCity("Durban", "Cape Town"));
		assertTrue(ActivityMatch.matches("soccer", "drama, soccer"));
		assertTrue(ActivityMatch.matches("singing", "singing"));
		assertFalse(ActivityMatch.matches("choir", "soccer"));
		assertEquals("drama,singing", ActivityMatch.normalize("Drama, gmail, singing"));
	}

	@Test
	void aFreeOrderIsClaimedAndWhatsAppIsOptIn() {
		assertTrue(OrderTotals.claim(BigDecimal.ZERO));
		assertFalse(OrderTotals.claim(new BigDecimal("10.00")));
		assertEquals(new BigDecimal("0.00"), OrderTotals.fee(BigDecimal.ZERO, false));
		assertFalse(WhatsAppPolicy.nearbyBlast());
		assertFalse(WhatsAppPolicy.digest(false));
		assertTrue(WhatsAppPolicy.digest(true));
		assertFalse(WhatsAppPolicy.bookingConfirmation(false));
		assertTrue(WhatsAppPolicy.bookingConfirmation(true));
	}

	@Test
	void cityNoticeReachesOnlyAnOptedInPersonInThatCity() {
		assertTrue(GeoNotice.matches(true, "Cape Town", false, null, "", "cape town", false, null, "soccer"));
		assertFalse(GeoNotice.matches(true, "Durban", false, null, "soccer", "Cape Town", false, null, "soccer"));
		assertFalse(GeoNotice.matches(false, "Cape Town", false, null, "soccer", "Cape Town", false, null, "soccer"));
		assertFalse(new User().isCityNotices());

		assertTrue(GeoNotice.matches(true, "Johannesburg", true, "Wits", "soccer,drama", "Johannesburg", true, "Wits", "soccer"));
		assertFalse(GeoNotice.matches(true, "Johannesburg", true, "Wits", "singing", "Johannesburg", true, "Wits", "soccer"));
		assertFalse(GeoNotice.matches(true, "Johannesburg", true, "UCT", "soccer", "Johannesburg", true, "Wits", "soccer"));
		assertFalse(GeoNotice.matches(true, "Johannesburg", false, null, "", "Johannesburg", true, "Wits", null));
		assertTrue(GeoNotice.matches(true, "Johannesburg", true, "Wits", "", "Johannesburg", true, "Wits", null));

		String free = GeoNotice.message("Choir night", "Cape Town", "choir-night", false);
		String paid = GeoNotice.message("Derby", "Cape Town", "derby", true);
		assertTrue(free.contains("Choir night"));
		assertTrue(free.contains("Cape Town"));
		assertTrue(free.contains("free"));
		assertTrue(free.contains("/events/choir-night"));
		assertTrue(paid.contains("paid"));
		assertTrue(paid.contains("/events/derby"));
		assertFalse(free.contains("-33"));
		assertFalse(GeoNotice.tracksCoordinates());
		assertEquals("Cape Town", GeoNotice.savedPlace("Cape Town", "-33.9", "18.4"));
		assertFalse(GeoNotice.savedPlace("Cape Town", "-33.9", "18.4").contains("-33"));
		for (Field field : User.class.getDeclaredFields()) {
			String name = field.getName().toLowerCase();
			assertFalse(name.equals("lat") || name.equals("lng") || name.equals("latitude") || name.equals("longitude")
					|| name.contains("gps"));
		}

		assertFalse(GeoNotice.allowSend(GeoNotice.MAX_PER_WINDOW, false));
		assertTrue(GeoNotice.allowSend(GeoNotice.MAX_PER_WINDOW - 1, false));
		assertFalse(GeoNotice.allowSend(0, true));
		assertFalse(GeoNotice.whatsAppForThisEvent(true, false));
		assertFalse(GeoNotice.whatsAppForThisEvent(false, true));
		assertTrue(GeoNotice.whatsAppForThisEvent(true, true));
		assertFalse(WhatsAppPolicy.nearbyBlast());
	}
}
