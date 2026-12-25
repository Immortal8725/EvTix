package za.vula.api.organizer.tier;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;

/**
 * Pure domain rules and POPIA-safe DTOs for Organiser Tiers 1-3, emblems,
 * partner shop limits, and server-side insights gating.
 */
public final class OrganizerTierRules {
	public static final String POPIA_NOTICE =
			"POPIA-safe guarantee: All audience insights are strictly aggregated demand trends "
					+ "and opt-in follower counts. Personal emails, phone numbers, and individual identities "
					+ "are never exposed.";

	public static final int UNLIMITED_PARTNER_SHOPS = -1;

	public enum Tier {
		FREE(0, "Free Organiser", "Launch events and track core ticket counts.", 0, "R0/mo", Emblem.NONE, "No emblem", 0, false, false, false),
		TIER_1(1, "Verified Organiser", "Build trust with a Silver emblem, area demand overview, and partner shops.", 14900, "R149/mo", Emblem.SILVER_TICK, "Silver Verified", 2, false, false, false),
		TIER_2(2, "Pro Organiser", "Gold verified emblem, priority Explore reach, and deep POPIA-safe audience insights.", 39900, "R399/mo", Emblem.GOLD_TICK, "Gold Verified", UNLIMITED_PARTNER_SHOPS, true, false, false),
		TIER_3(3, "Premier Promoter", "Black & Gold Crown emblem, city-wide Trend Radar, featured Explore slots, and reduced platform fees.", 89900, "R899/mo", Emblem.CROWN_GOLD, "Premier Crown", UNLIMITED_PARTNER_SHOPS, true, true, true);

		private final int rank;
		private final String displayName;
		private final String tagline;
		private final int monthlyPriceCents;
		private final String priceDisplay;
		private final Emblem emblem;
		private final String emblemLabel;
		private final int maxPartnerShopsPerEvent;
		private final boolean priorityExplore;
		private final boolean featuredExplore;
		private final boolean reducedPlatformFee;

		Tier(
				int rank,
				String displayName,
				String tagline,
				int monthlyPriceCents,
				String priceDisplay,
				Emblem emblem,
				String emblemLabel,
				int maxPartnerShopsPerEvent,
				boolean priorityExplore,
				boolean featuredExplore,
				boolean reducedPlatformFee) {
			this.rank = rank;
			this.displayName = displayName;
			this.tagline = tagline;
			this.monthlyPriceCents = monthlyPriceCents;
			this.priceDisplay = priceDisplay;
			this.emblem = emblem;
			this.emblemLabel = emblemLabel;
			this.maxPartnerShopsPerEvent = maxPartnerShopsPerEvent;
			this.priorityExplore = priorityExplore;
			this.featuredExplore = featuredExplore;
			this.reducedPlatformFee = reducedPlatformFee;
		}

		public int rank() {
			return rank;
		}

		public String displayName() {
			return displayName;
		}

		public String tagline() {
			return tagline;
		}

		public int monthlyPriceCents() {
			return monthlyPriceCents;
		}

		public String priceDisplay() {
			return priceDisplay;
		}

		public Emblem emblem() {
			return emblem;
		}

		public String emblemLabel() {
			return emblemLabel;
		}

		public int maxPartnerShopsPerEvent() {
			return maxPartnerShopsPerEvent;
		}

		public boolean priorityExplore() {
			return priorityExplore;
		}

		public boolean featuredExplore() {
			return featuredExplore;
		}

		public boolean reducedPlatformFee() {
			return reducedPlatformFee;
		}

		public boolean isAtLeast(Tier required) {
			return required != null && this.rank >= required.rank;
		}

		public static Tier fromString(String raw) {
			if (raw == null || raw.isBlank()) {
				return FREE;
			}
			String norm = raw.trim().toUpperCase(Locale.ROOT);
			for (Tier t : values()) {
				if (t.name().equals(norm)) {
					return t;
				}
			}
			return FREE;
		}

		public static Tier parsePaidTierOrNull(String raw) {
			if (raw == null || raw.isBlank()) {
				return null;
			}
			String norm = raw.trim().toUpperCase(Locale.ROOT);
			return switch (norm) {
				case "TIER_1" -> TIER_1;
				case "TIER_2" -> TIER_2;
				case "TIER_3" -> TIER_3;
				default -> null;
			};
		}
	}

	public enum Emblem {
		NONE,
		SILVER_TICK,
		GOLD_TICK,
		CROWN_GOLD
	}

	public record PlanDefinition(
			String tier,
			String name,
			String tagline,
			int monthlyPriceCents,
			String currency,
			String priceDisplay,
			String emblem,
			String emblemLabel,
			int maxPartnerShopsPerEvent,
			boolean priorityExplore,
			boolean featuredExplore,
			boolean reducedPlatformFee,
			List<String> features,
			List<String> insightsUnlocked) {}

	public record BasicMetrics(
			int totalEvents,
			int publishedEvents,
			long ticketsSold,
			long optInFollowers) {}

	public record CityDemand(
			String city,
			long interestSignals,
			long eventsCount,
			long activeShops) {}

	public record Tier1Insights(
			List<CityDemand> cityInterestOverview,
			long newAttendees,
			long repeatAttendees,
			double repeatAttendeePct,
			int maxPartnerShopsPerEvent) {}

	public record CategoryDemand(
			String category,
			long interestCount,
			long ticketOrders) {}

	public record PeakTimeSlot(
			String dayOfWeek,
			int hourOfDay,
			long orderCount) {}

	public record SpendBand(
			String bandLabel,
			long orderCount,
			double sharePct) {}

	public record Tier2Insights(
			List<CategoryDemand> topCategories,
			List<PeakTimeSlot> peakBuyingTimes,
			List<SpendBand> spendBands,
			double averageSquadSize,
			long optInFollowerReach) {}

	public record TrendingArea(
			String city,
			String topCategory,
			long recentSignals,
			double momentumScore,
			long nearbyShopsCount) {}

	public record Tier3TrendRadar(
			List<TrendingArea> heatingUpAreas,
			List<CategoryDemand> risingCategories,
			long vipOptInCount,
			boolean featuredExploreEligible,
			boolean reducedPlatformFeeActive) {}

	public record GatedSection<T>(
			boolean locked,
			String requiredTier,
			String requiredTierName,
			T data) {}

	public record OrganizerInsightsResponse(
			String activeTier,
			String emblem,
			String cityFilter,
			String popiaNotice,
			BasicMetrics basic,
			GatedSection<Tier1Insights> tier1,
			GatedSection<Tier2Insights> tier2,
			GatedSection<Tier3TrendRadar> tier3) {}

	public static final List<PlanDefinition> PLANS = List.of(
			new PlanDefinition(
					Tier.FREE.name(),
					Tier.FREE.displayName(),
					Tier.FREE.tagline(),
					Tier.FREE.monthlyPriceCents(),
					"ZAR",
					Tier.FREE.priceDisplay(),
					Tier.FREE.emblem().name(),
					Tier.FREE.emblemLabel(),
					Tier.FREE.maxPartnerShopsPerEvent(),
					false,
					false,
					false,
					List.of(
							"Standard event publishing & QR check-in",
							"Basic ticket counts and opt-in follower counter",
							"Post updates with Organiser role badge"),
					List.of("Core event & ticket totals")),
			new PlanDefinition(
					Tier.TIER_1.name(),
					Tier.TIER_1.displayName(),
					Tier.TIER_1.tagline(),
					Tier.TIER_1.monthlyPriceCents(),
					"ZAR",
					Tier.TIER_1.priceDisplay(),
					Tier.TIER_1.emblem().name(),
					Tier.TIER_1.emblemLabel(),
					Tier.TIER_1.maxPartnerShopsPerEvent(),
					false,
					false,
					false,
					List.of(
							"Silver Verified Organiser emblem on posts & profiles",
							"Attach up to 2 partner food, catering or merch Shops per event",
							"City & area interest overview",
							"New vs repeat attendee breakdown"),
					List.of("City/area demand overview", "New vs repeat attendee ratio")),
			new PlanDefinition(
					Tier.TIER_2.name(),
					Tier.TIER_2.displayName(),
					Tier.TIER_2.tagline(),
					Tier.TIER_2.monthlyPriceCents(),
					"ZAR",
					Tier.TIER_2.priceDisplay(),
					Tier.TIER_2.emblem().name(),
					Tier.TIER_2.emblemLabel(),
					Tier.TIER_2.maxPartnerShopsPerEvent(),
					true,
					false,
					false,
					List.of(
							"Azantix Gold Verified emblem across Explore & posts",
							"Priority Explore ranking boost",
							"Unlimited partner Shops attached to any event",
							"Deep aggregated audience insights & opt-in reach stats"),
					List.of(
							"Everything in Tier 1",
							"Top categories & vibes by city",
							"Peak ticket-buying days & hours",
							"Average spend bands & typical squad sizes",
							"Opt-in follower broadcast reach")),
			new PlanDefinition(
					Tier.TIER_3.name(),
					Tier.TIER_3.displayName(),
					Tier.TIER_3.tagline(),
					Tier.TIER_3.monthlyPriceCents(),
					"ZAR",
					Tier.TIER_3.priceDisplay(),
					Tier.TIER_3.emblem().name(),
					Tier.TIER_3.emblemLabel(),
					Tier.TIER_3.maxPartnerShopsPerEvent(),
					true,
					true,
					true,
					List.of(
							"Black & Gold Premier Crown emblem",
							"Featured Explore slots eligibility",
							"City-wide Trend Radar before you book a venue",
							"VIP opt-in early-access list count & reduced platform fee badge",
							"Recurring Stories — auto-republish daily or weekly on the Home strip"),
					List.of(
							"Everything in Tier 2",
							"City-wide Trend Radar (heating-up areas & rising genres)",
							"VIP opt-in list metrics")));

	private OrganizerTierRules() {}

	/**
	 * Resolves the caller's effective server-side tier from subscription state.
	 * Expired, canceled, or past-due subscriptions automatically downgrade to FREE.
	 */
	public static Tier effectiveTier(String rawTier, String status, OffsetDateTime expiresAt, OffsetDateTime now) {
		if (rawTier == null || rawTier.isBlank() || status == null || status.isBlank()) {
			return Tier.FREE;
		}
		String normStatus = status.trim().toUpperCase(Locale.ROOT);
		if (!"ACTIVE".equals(normStatus) && !"TRIAL".equals(normStatus)) {
			return Tier.FREE;
		}
		OffsetDateTime refNow = now == null ? OffsetDateTime.now() : now;
		if (expiresAt != null && expiresAt.isBefore(refNow)) {
			return Tier.FREE;
		}
		return Tier.fromString(rawTier);
	}

	public static boolean canAttachPartnerShop(Tier tier, int currentPartnerShopCount) {
		Tier safe = tier == null ? Tier.FREE : tier;
		int limit = safe.maxPartnerShopsPerEvent();
		if (limit == UNLIMITED_PARTNER_SHOPS) {
			return true;
		}
		return currentPartnerShopCount >= 0 && currentPartnerShopCount < limit;
	}

	public static boolean canAccessInsightsSection(Tier activeTier, Tier requiredTier) {
		Tier safeActive = activeTier == null ? Tier.FREE : activeTier;
		return safeActive.isAtLeast(requiredTier);
	}

	/**
	 * Server-gates every insights section by the caller's effective tier.
	 * Sections above activeTier always return locked=true and data=null so higher-tier
	 * intelligence is never leaked in the payload.
	 */
	public static OrganizerInsightsResponse gateInsights(
			Tier activeTier,
			String cityFilter,
			BasicMetrics basic,
			Tier1Insights tier1Data,
			Tier2Insights tier2Data,
			Tier3TrendRadar tier3Data) {
		Tier safe = activeTier == null ? Tier.FREE : activeTier;
		boolean allowT1 = canAccessInsightsSection(safe, Tier.TIER_1);
		boolean allowT2 = canAccessInsightsSection(safe, Tier.TIER_2);
		boolean allowT3 = canAccessInsightsSection(safe, Tier.TIER_3);

		return new OrganizerInsightsResponse(
				safe.name(),
				safe.emblem().name(),
				cityFilter == null ? "" : cityFilter.trim(),
				POPIA_NOTICE,
				basic,
				new GatedSection<>(!allowT1, Tier.TIER_1.name(), Tier.TIER_1.displayName(), allowT1 ? tier1Data : null),
				new GatedSection<>(!allowT2, Tier.TIER_2.name(), Tier.TIER_2.displayName(), allowT2 ? tier2Data : null),
				new GatedSection<>(!allowT3, Tier.TIER_3.name(), Tier.TIER_3.displayName(), allowT3 ? tier3Data : null));
	}

	public static double round1(double value) {
		return Math.round(value * 10.0) / 10.0;
	}
}
