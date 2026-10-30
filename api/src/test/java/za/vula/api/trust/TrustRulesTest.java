package za.vula.api.trust;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.organiser.SeatPlan;

class TrustRulesTest {
	final OffsetDateTime now = OffsetDateTime.parse("2026-10-29T18:00:00+02:00");

	@Test
	void onlyAttendeesReviewAfterTheEvent() {
		assertThrows(ApiException.class, () -> TrustRules.requireCanReview(true, now.plusHours(1), now));
		assertThrows(ApiException.class, () -> TrustRules.requireCanReview(false, now.minusHours(1), now));
		TrustRules.requireCanReview(true, now.minusHours(1), now);
	}

	@Test
	void ratingIsOneToFive() {
		assertEquals(5, TrustRules.rating("5"));
		assertThrows(ApiException.class, () -> TrustRules.rating(0));
		assertThrows(ApiException.class, () -> TrustRules.rating("six"));
		assertEquals(4.3, TrustRules.average(List.of(5, 4, 4)));
		assertEquals(0, TrustRules.average(List.of()));
	}

	@Test
	void questionsNeedAPurposeAndAvoidSensitiveData() {
		Map<String, Object> q = new HashMap<>(Map.of("label", "T-shirt size", "kind", "choice", "options", List.of("S", "M", "L")));
		assertThrows(ApiException.class, () -> TrustRules.question(q));
		q.put("purpose", "So we print the right shirts");
		assertEquals(3, TrustRules.question(q).options().size());
		assertThrows(ApiException.class, () -> TrustRules.question(Map.of("label", "Your ID number", "kind", "text", "purpose", "x")));
		assertThrows(ApiException.class, () -> TrustRules.question(Map.of("label", "Pick", "kind", "choice", "options", List.of("A"), "purpose", "x")));
	}

	@Test
	void answersAreChecked() {
		TrustRules.Question yes = new TrustRules.Question("1", null, "Need parking?", "yesno", List.of(), true, "Parking");
		assertEquals("Yes", TrustRules.answer(yes, "YES"));
		assertThrows(ApiException.class, () -> TrustRules.answer(yes, ""));
		assertThrows(ApiException.class, () -> TrustRules.answer(yes, "maybe"));
		TrustRules.Question choice = new TrustRules.Question("2", "tt", "Size", "choice", List.of("S", "M"), false, "Shirts");
		assertEquals("", TrustRules.answer(choice, " "));
		assertThrows(ApiException.class, () -> TrustRules.answer(choice, "XL"));
		assertTrue(TrustRules.applies(choice, Set.of("tt")));
		assertFalse(TrustRules.applies(choice, Set.of("other")));
	}

	@Test
	void csvEscapesAndBlocksFormulas() {
		assertEquals("\"a,b\"", TrustRules.csv("a,b"));
		assertEquals("'=SUM(A1)", TrustRules.csv("=SUM(A1)"));
		assertEquals("", TrustRules.csv(null));
	}

	@Test
	void apiKeysAreHashedAndUnique() {
		String a = TrustRules.newKey();
		String b = TrustRules.newKey();
		assertNotEquals(a, b);
		assertTrue(TrustRules.wellFormed(a));
		assertFalse(TrustRules.wellFormed("azx_live_short"));
		assertEquals(64, TrustRules.hash(a).length());
		assertFalse(TrustRules.hash(a).contains(a));
		assertEquals(TrustRules.hash(a), TrustRules.hash(a));
		assertEquals(13, TrustRules.prefix(a).length());
	}

	@Test
	void supportStatusAndTopic() {
		TrustRules.requireSupportStatus("resolved");
		assertThrows(ApiException.class, () -> TrustRules.requireSupportStatus("deleted"));
		assertEquals("other", TrustRules.topic("hack"));
		assertEquals("refunds", TrustRules.topic("Refunds"));
	}

	@Test
	void seatPlannerClampsLayoutAndStage() {
		Map<String, Object> l = SeatPlan.read(SeatPlan.layout(Map.of("x", 150, "y", -5, "aisles", List.of(10, 4, 4))));
		assertEquals(100, l.get("x"));
		assertEquals(0, l.get("y"));
		assertEquals(List.of(4, 10), l.get("aisles"));
		assertEquals("Stage", SeatPlan.read(SeatPlan.stage(Map.of("x", 30, "label", " "))).get("label"));
		assertEquals(null, SeatPlan.stage(null));
		assertThrows(ApiException.class, () -> SeatPlan.layout(Map.of("x", "left")));
	}
}
