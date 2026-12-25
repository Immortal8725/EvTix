package za.vula.api.shop;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import za.vula.api.common.ApiException;

/**
 * Pure scoring rules for the Azantix For You feed. Geo-aware, not geo-locked: local posts get a boost,
 * but a post that earns strong engagement in its first day breaks out nationally.
 */
public final class FeedRankingRules {
	public static final double GRAVITY = 1.35;
	public static final double LOCAL_BOOST = 3.0;
	public static final double NEW_LOCAL_BOOST = 2.2;
	public static final double BREAKOUT_BOOST = 2.5;
	public static final double FOLLOWING_BOOST = 3.5;
	public static final double AUTHOR_AFFINITY_BOOST = 2.0;
	public static final double ROLE_AFFINITY_BOOST = 1.0;
	public static final double BREAKOUT_ENGAGEMENT = 6.0;
	public static final double NEW_LOCAL_HOURS = 6.0;
	public static final double BREAKOUT_WINDOW_HOURS = 24.0;
	public static final int DIVERSITY_WINDOW = 10;
	public static final int DIVERSITY_MAX_PER_AUTHOR = 2;

	public static final String HIDE_POST = "HIDE_POST";
	public static final String MUTE_AUTHOR = "MUTE_AUTHOR";

	private FeedRankingRules() {}

	public enum Mode { FOR_YOU, FOLLOWING }

	public static Mode parseMode(String raw) {
		if (raw == null || raw.isBlank()) {
			return Mode.FOR_YOU;
		}
		String norm = raw.trim().toLowerCase(Locale.ROOT).replace('-', '_');
		return switch (norm) {
			case "for_you", "foryou" -> Mode.FOR_YOU;
			case "following" -> Mode.FOLLOWING;
			default -> throw ApiException.bad("Unknown feed mode. Use for_you or following.");
		};
	}

	public static String modeName(Mode mode) {
		return mode == Mode.FOLLOWING ? "following" : "for_you";
	}

	/** One candidate post with the signals the scorer needs. */
	public record Candidate(
			String postId,
			String authorId,
			String authorRoleBadge,
			String city,
			Instant createdAt,
			int reactions,
			int comments,
			int reposts,
			int opens) {}

	/** Viewer context. Any set may be empty for signed-out visitors. */
	public record Viewer(
			String city,
			String role,
			Set<String> followingAuthorIds,
			Set<String> engagedAuthorIds,
			Set<String> hiddenPostIds,
			Set<String> mutedAuthorIds) {
		public static Viewer anonymous(String city, String role) {
			return new Viewer(city, role, Set.of(), Set.of(), Set.of(), Set.of());
		}
	}

	public record Scored(Candidate candidate, double score, String reason, Map<String, Double> signals) {}

	public static double ageHours(Instant createdAt, Instant now) {
		if (createdAt == null) {
			return 24 * 30;
		}
		double h = Duration.between(createdAt, now).toMillis() / 3_600_000.0;
		return Math.max(0, h);
	}

	/** Gravity decay: 1 / (ageHours + 2)^1.35. */
	public static double freshness(double ageHours) {
		return 1.0 / Math.pow(Math.max(0, ageHours) + 2.0, GRAVITY);
	}

	public static double weightedEngagement(int reposts, int comments, int reactions, int opens) {
		return Math.max(0, reposts) * 5.0
				+ Math.max(0, comments) * 4.0
				+ Math.max(0, reactions) * 1.5
				+ Math.max(0, opens) * 0.5;
	}

	public static boolean sameCity(String a, String b) {
		if (a == null || b == null) {
			return false;
		}
		String x = a.trim().toLowerCase(Locale.ROOT);
		String y = b.trim().toLowerCase(Locale.ROOT);
		if (x.isEmpty() || y.isEmpty()) {
			return false;
		}
		return x.equals(y) || x.contains(y) || y.contains(x);
	}

	static String roleBadgeFor(String role) {
		if (role == null || role.isBlank()) {
			return null;
		}
		String r = role.trim().toUpperCase(Locale.ROOT);
		if ("ALL".equals(r)) {
			return null;
		}
		if (ShopRules.ROLE_BADGES.contains(r)) {
			return r;
		}
		return switch (r) {
			case "ORGANISER", "ORGANIZER_ADMIN" -> "ORGANIZER";
			case "VENDOR" -> "SHOP";
			case "BUYER", "USER" -> "MEMBER";
			default -> null;
		};
	}

	public static Scored score(Candidate c, Viewer v, Instant now) {
		double age = ageHours(c.createdAt(), now);
		double fresh = freshness(age);
		double engagement = weightedEngagement(c.reposts(), c.comments(), c.reactions(), c.opens());
		boolean local = sameCity(c.city(), v.city());
		boolean newLocal = local && age < NEW_LOCAL_HOURS;
		boolean breakout = engagement >= BREAKOUT_ENGAGEMENT && age <= BREAKOUT_WINDOW_HOURS;
		boolean following = v.followingAuthorIds().contains(c.authorId());
		boolean authorAffinity = v.engagedAuthorIds().contains(c.authorId());
		String badge = roleBadgeFor(v.role());
		boolean roleAffinity = badge != null && badge.equalsIgnoreCase(c.authorRoleBadge() == null ? "" : c.authorRoleBadge());

		// Freshness multiplies a base of 1 plus engagement, so engagement matters most while a post is young.
		double base = fresh * (1.0 + engagement) * 4.0;
		double score = base
				+ (local ? LOCAL_BOOST : 0)
				+ (newLocal ? NEW_LOCAL_BOOST : 0)
				+ (breakout ? BREAKOUT_BOOST : 0)
				+ (following ? FOLLOWING_BOOST : 0)
				+ (authorAffinity ? AUTHOR_AFFINITY_BOOST : 0)
				+ (roleAffinity ? ROLE_AFFINITY_BOOST : 0);

		String reason = null;
		if (newLocal) {
			reason = "New local post";
		} else if (local) {
			reason = "Near you · " + v.city().trim();
		} else if (breakout || engagement >= BREAKOUT_ENGAGEMENT) {
			reason = "Trending";
		} else if (following) {
			reason = "Following";
		}

		Map<String, Double> signals = new LinkedHashMap<>();
		signals.put("freshness", round(fresh));
		signals.put("engagement", round(engagement));
		signals.put("local", local ? LOCAL_BOOST : 0);
		signals.put("newLocal", newLocal ? NEW_LOCAL_BOOST : 0);
		signals.put("breakout", breakout ? BREAKOUT_BOOST : 0);
		signals.put("following", following ? FOLLOWING_BOOST : 0);
		signals.put("authorAffinity", authorAffinity ? AUTHOR_AFFINITY_BOOST : 0);
		signals.put("roleAffinity", roleAffinity ? ROLE_AFFINITY_BOOST : 0);
		return new Scored(c, round(score), reason, signals);
	}

	static double round(double v) {
		return Math.round(v * 10000.0) / 10000.0;
	}

	public static boolean hidden(Candidate c, Viewer v) {
		return v.hiddenPostIds().contains(c.postId()) || v.mutedAuthorIds().contains(c.authorId());
	}

	/** Scores, drops hidden posts and muted authors, sorts by score (newest first on ties). */
	public static List<Scored> rankForYou(List<Candidate> candidates, Viewer v, Instant now) {
		List<Scored> scored = new ArrayList<>();
		for (Candidate c : candidates) {
			if (hidden(c, v)) {
				continue;
			}
			scored.add(score(c, v, now));
		}
		scored.sort(Comparator.comparingDouble(Scored::score).reversed()
				.thenComparing(s -> s.candidate().createdAt() == null ? Instant.EPOCH : s.candidate().createdAt(),
						Comparator.reverseOrder()));
		return diversify(scored);
	}

	/**
	 * Diversity pass: no single author appears more than twice in the first 10 items. Overflow posts from a
	 * prolific author are pushed to just after the first 10 rather than dropped.
	 */
	public static List<Scored> diversify(List<Scored> ranked) {
		List<Scored> head = new ArrayList<>();
		List<Scored> deferred = new ArrayList<>();
		Map<String, Integer> counts = new HashMap<>();
		int i = 0;
		while (i < ranked.size() && head.size() < DIVERSITY_WINDOW) {
			Scored s = ranked.get(i++);
			String author = s.candidate().authorId();
			int n = counts.getOrDefault(author, 0);
			if (n >= DIVERSITY_MAX_PER_AUTHOR) {
				deferred.add(s);
				continue;
			}
			counts.put(author, n + 1);
			head.add(s);
		}
		List<Scored> out = new ArrayList<>(head);
		out.addAll(deferred);
		out.addAll(ranked.subList(i, ranked.size()));
		return out;
	}

	public static String requireFeedbackAction(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Choose NOT_INTERESTED, MUTE_AUTHOR or UNDO.");
		}
		String norm = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
		if (norm.equals("HIDE_POST") || norm.equals("NOT_INTERESTED_IN_POST")) {
			norm = "NOT_INTERESTED";
		}
		if (norm.equals("MUTE")) {
			norm = "MUTE_AUTHOR";
		}
		if (!norm.equals("NOT_INTERESTED") && !norm.equals("MUTE_AUTHOR") && !norm.equals("UNDO")) {
			throw ApiException.bad("Unknown feedback action. Use NOT_INTERESTED, MUTE_AUTHOR or UNDO.");
		}
		return norm;
	}

	public static String requireTargetType(String raw) {
		String norm = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!norm.equals("POST") && !norm.equals("EVENT") && !norm.equals("SHOP")) {
			throw ApiException.bad("targetType must be POST, EVENT or SHOP.");
		}
		return norm;
	}

	public static String requireInteractionAction(String raw) {
		String norm = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!norm.equals("VIEW") && !norm.equals("OPEN") && !norm.equals("CLICK") && !norm.equals("SHARE")) {
			throw ApiException.bad("action must be VIEW, OPEN, CLICK or SHARE.");
		}
		return norm;
	}

	public static UUID requireUuid(String raw, String what) {
		try {
			return UUID.fromString(raw == null ? "" : raw.trim());
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Invalid " + what + ".");
		}
	}

	public static int clampLimit(Integer limit) {
		if (limit == null) {
			return 30;
		}
		return Math.max(1, Math.min(60, limit));
	}
}
