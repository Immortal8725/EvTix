package za.vula.api.shop;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import za.vula.api.common.ApiException;

public final class ShopRules {
	public static final Set<String> SHOP_TYPES = Set.of("FOOD_MENU", "CATERING", "SERVICES", "PRODUCTS");
	public static final Set<String> PRICING_UNITS = Set.of(
			"PER_ITEM", "PER_PERSON", "PER_PLATTER", "PER_SESSION", "STARTING_FROM");
	public static final Set<String> ROLE_BADGES = Set.of("SHOP", "CATERING", "SERVICES", "ORGANIZER", "MEMBER");

	public record ShopAddon(String name, int priceCents) {}

	public record ShopCapacity(
			Integer minGuests,
			Integer maxGuests,
			Integer leadTimeHours,
			boolean urgentAvailable,
			Integer urgentMaxGuests,
			Integer urgentLeadTimeHours) {}

	public record RatingSummary(BigDecimal avg, int count) {}

	private ShopRules() {}

	public static String requireShopType(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Choose a shop mode (Food & Menu, Catering, Services & Skills, or Products).");
		}
		String norm = raw.trim().toUpperCase(Locale.ROOT);
		if (!SHOP_TYPES.contains(norm)) {
			throw ApiException.bad("Unsupported shop mode: " + raw);
		}
		return norm;
	}

	public static String requirePricingUnit(String raw) {
		if (raw == null || raw.isBlank()) {
			return "PER_ITEM";
		}
		String norm = raw.trim().toUpperCase(Locale.ROOT);
		if (!PRICING_UNITS.contains(norm)) {
			throw ApiException.bad("Unsupported pricing unit: " + raw);
		}
		return norm;
	}

	public static String slugify(String raw) {
		String s = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
		s = s.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
		if (s.length() > 64) {
			s = s.substring(0, 64).replaceAll("-+$", "");
		}
		if (s.length() < 3) {
			s = "shop-" + UUID.randomUUID().toString().replace("-", "").substring(0, 6);
		}
		return s;
	}

	public static String cleanUrl(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String s = raw.trim();
		if (s.length() > 1000) {
			throw ApiException.bad("URL is too long.");
		}
		if (s.startsWith("https://") || s.startsWith("http://") || s.startsWith("/api/v1/media/")) {
			return s;
		}
		throw ApiException.bad("Image URL must start with https:// or http://");
	}

	/**
	 * Optional photo attached to a Service/Shop review. Blank means no photo (null). Otherwise it must be a
	 * safe https:// link (for example a Supabase public URL) or an uploaded /api/v1/media/... path.
	 */
	public static String cleanReviewPhotoUrl(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String s = raw.trim();
		if (s.length() > 1000) {
			throw ApiException.bad("Photo link is too long.");
		}
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			if (Character.isWhitespace(c) || Character.isISOControl(c) || c == '"' || c == '\'' || c == '<' || c == '>' || c == '\\') {
				throw ApiException.bad("Review photo must be an uploaded photo or a safe https:// link.");
			}
		}
		if (s.contains("..")) {
			throw ApiException.bad("Review photo must be an uploaded photo or a safe https:// link.");
		}
		if (s.startsWith("/api/v1/media/") && s.length() > "/api/v1/media/".length()) {
			return s;
		}
		if (s.regionMatches(true, 0, "https://", 0, 8)) {
			String rest = s.substring(8);
			int end = rest.length();
			for (char sep : new char[] { '/', '?', '#' }) {
				int idx = rest.indexOf(sep);
				if (idx >= 0 && idx < end) {
					end = idx;
				}
			}
			String host = rest.substring(0, end);
			if (!host.isEmpty() && !host.contains("@") && host.matches("[A-Za-z0-9.-]+(:[0-9]{1,5})?")) {
				return s;
			}
		}
		throw ApiException.bad("Review photo must be an uploaded photo or a safe https:// link.");
	}

	public static List<ShopAddon> sanitizeAddons(List<ShopAddon> raw) {
		if (raw == null || raw.isEmpty()) {
			return List.of();
		}
		List<ShopAddon> clean = new ArrayList<>();
		for (ShopAddon a : raw) {
			if (a == null || a.name() == null || a.name().isBlank()) {
				continue;
			}
			String name = a.name().trim();
			if (name.length() > 80) {
				name = name.substring(0, 80);
			}
			if (a.priceCents() < 0) {
				throw ApiException.bad("Add-on price cannot be negative.");
			}
			clean.add(new ShopAddon(name, a.priceCents()));
			if (clean.size() >= 25) {
				break;
			}
		}
		return List.copyOf(clean);
	}

	public static void assertOwner(UUID ownerUserId, UUID currentUserId, boolean isAdmin) {
		if (isAdmin) {
			return;
		}
		if (ownerUserId == null || currentUserId == null || !ownerUserId.equals(currentUserId)) {
			throw ApiException.forbidden("Only the shop owner can make changes to this shop.");
		}
	}

	public static void assertNotSelfRating(UUID ownerUserId, UUID currentUserId) {
		if (ownerUserId != null && ownerUserId.equals(currentUserId)) {
			throw ApiException.bad("You cannot rate your own shop.");
		}
	}

	public static int requireStars(Integer stars) {
		if (stars == null || stars < 1 || stars > 5) {
			throw ApiException.bad("Rating must be between 1 and 5 stars.");
		}
		return stars;
	}

	public static RatingSummary recalculateRating(List<Integer> starValues) {
		if (starValues == null || starValues.isEmpty()) {
			return new RatingSummary(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), 0);
		}
		long sum = 0;
		for (int s : starValues) {
			sum += s;
		}
		BigDecimal avg = BigDecimal.valueOf(sum)
				.divide(BigDecimal.valueOf(starValues.size()), 2, RoundingMode.HALF_UP);
		return new RatingSummary(avg, starValues.size());
	}

	/**
	 * Matches shops against guest count and turnaround hours, supporting urgent backup catering
	 * (e.g. 300 guests needed within 3 hours).
	 */
	public static boolean matchesCateringUrgent(
			ShopCapacity cap, Integer guests, Integer neededWithinHours, boolean urgentOnly) {
		if (cap == null) {
			return false;
		}
		boolean urgentCapable = cap.urgentAvailable()
				&& (neededWithinHours == null
						|| (cap.urgentLeadTimeHours() != null && cap.urgentLeadTimeHours() <= neededWithinHours))
				&& (guests == null
						|| (cap.urgentMaxGuests() != null && cap.urgentMaxGuests() >= guests));

		if (urgentOnly) {
			return urgentCapable;
		}
		if (neededWithinHours != null) {
			boolean normalCapable = cap.leadTimeHours() != null
					&& cap.leadTimeHours() <= neededWithinHours
					&& (guests == null || (cap.maxGuests() != null && cap.maxGuests() >= guests));
			return urgentCapable || normalCapable;
		}
		if (guests != null) {
			boolean normalGuests = cap.maxGuests() != null && cap.maxGuests() >= guests;
			return urgentCapable || normalGuests;
		}
		return true;
	}

	/** True when the shop specifically satisfies the request via its urgent backup capability. */
	public static boolean isUrgentMatch(ShopCapacity cap, Integer guests, Integer neededWithinHours) {
		if (cap == null || !cap.urgentAvailable()) {
			return false;
		}
		if (neededWithinHours != null
				&& (cap.urgentLeadTimeHours() == null || cap.urgentLeadTimeHours() > neededWithinHours)) {
			return false;
		}
		if (guests != null && (cap.urgentMaxGuests() == null || cap.urgentMaxGuests() < guests)) {
			return false;
		}
		return true;
	}

	/** Derives the subtle post role badge on the server so clients cannot spoof badges. */
	public static String deriveRoleBadge(String userRole, String linkedShopType, boolean userHasAnyShop) {
		if (linkedShopType != null && !linkedShopType.isBlank()) {
			String norm = linkedShopType.trim().toUpperCase(Locale.ROOT);
			if ("CATERING".equals(norm)) {
				return "CATERING";
			}
			if ("SERVICES".equals(norm)) {
				return "SERVICES";
			}
			return "SHOP";
		}
		if (userRole != null && "organizer".equalsIgnoreCase(userRole.trim())) {
			return "ORGANIZER";
		}
		if (userHasAnyShop) {
			return "SHOP";
		}
		return "MEMBER";
	}
}
