package za.vula.api.shop;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import za.vula.api.common.ApiException;

/** Pure server-side validation rules for Profile Wall reposts and "Post as..." role enforcement. */
public final class WallAndRepostRules {
	public enum PostAs {
		PERSONAL,
		SHOP,
		ORGANIZER
	}

	public enum RepostTargetKind {
		POST,
		SHOP,
		EVENT
	}

	private WallAndRepostRules() {}

	public static PostAs parsePostAs(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String norm = raw.trim().toUpperCase(Locale.ROOT);
		return switch (norm) {
			case "PERSONAL", "MEMBER" -> PostAs.PERSONAL;
			case "SHOP", "CATERING", "SERVICES" -> PostAs.SHOP;
			case "ORGANIZER", "ORGANISER" -> PostAs.ORGANIZER;
			default -> throw ApiException.bad("Unsupported Post-As role: " + raw);
		};
	}

	public static boolean canPostAsOrganizer(String userRole, boolean hasOrganizerRecord) {
		if (hasOrganizerRecord) {
			return true;
		}
		if (userRole == null) {
			return false;
		}
		String r = userRole.trim().toLowerCase(Locale.ROOT);
		return "organizer".equals(r) || "admin".equals(r);
	}

	/**
	 * Enforces the requested "Post as..." role on the server so clients cannot spoof badges.
	 * - PERSONAL always yields MEMBER even if the user owns a shop or is an organiser.
	 * - SHOP requires an owned shop type (otherwise 403) and derives CATERING / SERVICES / SHOP.
	 * - ORGANIZER requires organiser capability (otherwise 403) and yields ORGANIZER.
	 * - null (omitted) preserves backwards-compatible ShopRules.deriveRoleBadge behaviour.
	 */
	public static String resolvePostAsBadge(
			PostAs requested,
			String userRole,
			boolean hasOrganizerRecord,
			String ownedShopType,
			boolean userHasAnyShop) {
		if (requested == PostAs.PERSONAL) {
			return "MEMBER";
		}
		if (requested == PostAs.SHOP) {
			if (ownedShopType == null || ownedShopType.isBlank()) {
				throw ApiException.forbidden("You need an active shop that you own to post as a shop.");
			}
			return badgeForShopType(ownedShopType);
		}
		if (requested == PostAs.ORGANIZER) {
			if (!canPostAsOrganizer(userRole, hasOrganizerRecord)) {
				throw ApiException.forbidden("Only organisers can post with the Organiser badge.");
			}
			return "ORGANIZER";
		}
		return ShopRules.deriveRoleBadge(userRole, ownedShopType, userHasAnyShop);
	}

	public static String badgeForShopType(String shopType) {
		if (shopType == null || shopType.isBlank()) {
			return "SHOP";
		}
		String norm = shopType.trim().toUpperCase(Locale.ROOT);
		if ("CATERING".equals(norm)) {
			return "CATERING";
		}
		if ("SERVICES".equals(norm)) {
			return "SERVICES";
		}
		return "SHOP";
	}

	public static RepostTargetKind validateRepostTarget(UUID postId, UUID shopId, UUID eventId) {
		int count = (postId != null ? 1 : 0) + (shopId != null ? 1 : 0) + (eventId != null ? 1 : 0);
		if (count == 0) {
			throw ApiException.bad("Choose a post, shop, or event to repost.");
		}
		if (count > 1) {
			throw ApiException.bad("Repost one item at a time (post, shop, or event).");
		}
		if (postId != null) {
			return RepostTargetKind.POST;
		}
		if (shopId != null) {
			return RepostTargetKind.SHOP;
		}
		return RepostTargetKind.EVENT;
	}

	public static String sanitizeQuote(String raw) {
		if (raw == null) {
			return "";
		}
		String trimmed = raw.trim();
		return trimmed.length() > 500 ? trimmed.substring(0, 500) : trimmed;
	}

	public static Map<String, Object> buildRolesMap(boolean canPostAsShop, boolean canPostAsOrganizer) {
		Map<String, Object> roles = new LinkedHashMap<>();
		roles.put("canPostPersonal", true);
		roles.put("canPostAsShop", canPostAsShop);
		roles.put("canPostAsOrganizer", canPostAsOrganizer);
		return roles;
	}
}
