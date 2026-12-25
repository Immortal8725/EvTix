package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.shop.FeedRankingRules;
import za.vula.api.shop.FeedRankingRules.Candidate;
import za.vula.api.shop.FeedRankingRules.Mode;
import za.vula.api.shop.FeedRankingRules.Scored;
import za.vula.api.shop.FeedRankingRules.Viewer;

class FeedRankingRulesTest {
	private static final Instant NOW = Instant.parse("2026-12-25T08:00:00Z");

	private static Candidate post(String id, String author, String city, double ageHours, int reactions, int comments, int reposts) {
		return new Candidate(id, author, "MEMBER", city, NOW.minus((long) (ageHours * 60), ChronoUnit.MINUTES),
				reactions, comments, reposts, 0);
	}

	private static Viewer viewer(String city) {
		return Viewer.anonymous(city, null);
	}

	@Test
	void freshnessDecaysWithGravity() {
		assertEquals(1.0 / Math.pow(2, 1.35), FeedRankingRules.freshness(0), 1e-9);
		assertTrue(FeedRankingRules.freshness(1) > FeedRankingRules.freshness(24));
		assertTrue(FeedRankingRules.freshness(24) > FeedRankingRules.freshness(72));
		Scored young = FeedRankingRules.score(post("a", "u1", "Durban", 1, 0, 0, 0), viewer(null), NOW);
		Scored old = FeedRankingRules.score(post("b", "u2", "Durban", 70, 0, 0, 0), viewer(null), NOW);
		assertTrue(young.score() > old.score());
	}

	@Test
	void weightedEngagementUsesSpecWeights() {
		assertEquals(5.0 + 8.0 + 3.0 + 1.0, FeedRankingRules.weightedEngagement(1, 2, 2, 2), 1e-9);
		Scored quiet = FeedRankingRules.score(post("a", "u1", "Durban", 10, 0, 0, 0), viewer(null), NOW);
		Scored busy = FeedRankingRules.score(post("b", "u2", "Durban", 10, 0, 1, 1), viewer(null), NOW);
		assertTrue(busy.score() > quiet.score());
	}

	@Test
	void localBoostAndNewLocalStarter() {
		Scored local = FeedRankingRules.score(post("a", "u1", "Pretoria", 20, 0, 0, 0), viewer("pretoria"), NOW);
		Scored away = FeedRankingRules.score(post("b", "u2", "Cape Town", 20, 0, 0, 0), viewer("pretoria"), NOW);
		assertEquals(3.0, local.signals().get("local"), 1e-9);
		assertEquals(0.0, away.signals().get("local"), 1e-9);
		assertEquals("Near you · pretoria", local.reason());
		assertTrue(local.score() > away.score());

		Scored fresh = FeedRankingRules.score(post("c", "u3", "Pretoria", 2, 0, 0, 0), viewer("Pretoria"), NOW);
		assertEquals(2.2, fresh.signals().get("newLocal"), 1e-9);
		assertEquals("New local post", fresh.reason());
		Scored freshAway = FeedRankingRules.score(post("d", "u4", "Cape Town", 2, 0, 0, 0), viewer("Pretoria"), NOW);
		assertEquals(0.0, freshAway.signals().get("newLocal"), 1e-9);
	}

	@Test
	void nationalBreakoutLiftsEngagedPostsOutsideTheirCity() {
		// 2 reposts = 10 weighted engagement, within 24h.
		Scored breakout = FeedRankingRules.score(post("a", "u1", "Durban", 12, 0, 0, 2), viewer("Pretoria"), NOW);
		assertEquals(2.5, breakout.signals().get("breakout"), 1e-9);
		assertEquals("Trending", breakout.reason());

		Scored quietFar = FeedRankingRules.score(post("b", "u2", "Durban", 12, 0, 0, 0), viewer("Pretoria"), NOW);
		assertEquals(0.0, quietFar.signals().get("breakout"), 1e-9);
		assertTrue(breakout.score() > quietFar.score());

		// Older than 24h: no breakout, even if engagement is high.
		Scored stale = FeedRankingRules.score(post("c", "u3", "Durban", 30, 0, 0, 5), viewer("Pretoria"), NOW);
		assertEquals(0.0, stale.signals().get("breakout"), 1e-9);
	}

	@Test
	void personalAffinityBoostsFollowedAndEngagedAuthors() {
		Viewer v = new Viewer("Pretoria", "organizer", Set.of("followed"), Set.of("engaged"), Set.of(), Set.of());
		Scored f = FeedRankingRules.score(post("a", "followed", "Cape Town", 30, 0, 0, 0), v, NOW);
		Scored e = FeedRankingRules.score(post("b", "engaged", "Cape Town", 30, 0, 0, 0), v, NOW);
		Scored n = FeedRankingRules.score(post("c", "stranger", "Cape Town", 30, 0, 0, 0), v, NOW);
		assertEquals(3.5, f.signals().get("following"), 1e-9);
		assertEquals("Following", f.reason());
		assertEquals(2.0, e.signals().get("authorAffinity"), 1e-9);
		assertTrue(f.score() > e.score() && e.score() > n.score());

		Candidate org = new Candidate("d", "x", "ORGANIZER", "Cape Town", NOW.minus(30, ChronoUnit.HOURS), 0, 0, 0, 0);
		assertEquals(1.0, FeedRankingRules.score(org, v, NOW).signals().get("roleAffinity"), 1e-9);
		assertEquals(0.0, n.signals().get("roleAffinity"), 1e-9);
	}

	@Test
	void hiddenPostsAndMutedAuthorsAreFiltered() {
		Viewer v = new Viewer(null, null, Set.of(), Set.of(), Set.of("hide-me"), Set.of("muted"));
		List<Candidate> in = List.of(
				post("hide-me", "u1", "Pretoria", 1, 0, 0, 0),
				post("p2", "muted", "Pretoria", 1, 0, 0, 0),
				post("p3", "u3", "Pretoria", 1, 0, 0, 0));
		List<Scored> out = FeedRankingRules.rankForYou(in, v, NOW);
		assertEquals(1, out.size());
		assertEquals("p3", out.get(0).candidate().postId());
	}

	@Test
	void diversityCapsAnAuthorAtTwoInTheFirstTen() {
		List<Candidate> in = new ArrayList<>();
		// One prolific author with the 6 strongest posts, then others.
		for (int i = 0; i < 6; i++) {
			in.add(post("spam" + i, "prolific", "Pretoria", 1 + i * 0.1, 3, 2, 1));
		}
		for (int i = 0; i < 12; i++) {
			in.add(post("other" + i, "author" + i, "Pretoria", 3 + i * 0.1, 0, 0, 0));
		}
		List<Scored> out = FeedRankingRules.rankForYou(in, viewer("Pretoria"), NOW);
		assertEquals(in.size(), out.size(), "diversity reorders but never drops posts");
		long prolificInTop10 = out.subList(0, 10).stream()
				.filter(s -> s.candidate().authorId().equals("prolific")).count();
		assertTrue(prolificInTop10 <= 2, "prolific author appeared " + prolificInTop10 + " times in first 10");
		assertEquals(2, prolificInTop10);
	}

	@Test
	void modesAndFeedbackActionsAreValidated() {
		assertEquals(Mode.FOR_YOU, FeedRankingRules.parseMode(null));
		assertEquals(Mode.FOLLOWING, FeedRankingRules.parseMode("following"));
		assertThrows(ApiException.class, () -> FeedRankingRules.parseMode("random"));
		assertEquals("NOT_INTERESTED", FeedRankingRules.requireFeedbackAction("not_interested"));
		assertEquals("MUTE_AUTHOR", FeedRankingRules.requireFeedbackAction("MUTE_AUTHOR"));
		assertEquals("UNDO", FeedRankingRules.requireFeedbackAction("undo"));
		assertThrows(ApiException.class, () -> FeedRankingRules.requireFeedbackAction("DELETE"));
		assertEquals("POST", FeedRankingRules.requireTargetType("post"));
		assertThrows(ApiException.class, () -> FeedRankingRules.requireTargetType("USER"));
		assertEquals("OPEN", FeedRankingRules.requireInteractionAction("open"));
		assertThrows(ApiException.class, () -> FeedRankingRules.requireInteractionAction("LIKE"));
		assertEquals(30, FeedRankingRules.clampLimit(null));
		assertEquals(60, FeedRankingRules.clampLimit(500));
		assertFalse(FeedRankingRules.sameCity("", "Pretoria"));
		assertNull(FeedRankingRules.score(post("z", "u", "", 40, 0, 0, 0), viewer(null), NOW).reason());
	}
}
