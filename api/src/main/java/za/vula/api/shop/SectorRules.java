package za.vula.api.shop;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/**
 * The 5 Azantix sectors and their sub-categories, shared by validation and browse filtering.
 * Mirrors web/src/lib/sectors.ts.
 */
public final class SectorRules {
	private SectorRules() {}

	public static final String EVENTS = "events";
	public static final String RESTAURANTS = "restaurants";
	public static final String SERVICES = "services";
	public static final String SHOPS = "shops";
	public static final String CHURCHES = "churches";

	public static final Map<String, List<String>> SUBCATEGORIES = subcategories();

	private static Map<String, List<String>> subcategories() {
		Map<String, List<String>> m = new LinkedHashMap<>();
		m.put(EVENTS, List.of("concerts-live", "parties-nightlife", "weddings-private", "activities-hangouts", "sports-fitness"));
		m.put(RESTAURANTS, List.of("fine-dining", "lounges-bars", "shisanyama", "cafes-bakeries", "fast-casual"));
		m.put(SERVICES, List.of("events-media", "catering-decor", "beauty-hair", "home-everyday", "transport-logistics"));
		m.put(SHOPS, List.of("fashion-streetwear", "beauty-hair", "food-treats", "tech-phones", "home-decor", "event-supplies"));
		m.put(CHURCHES, List.of("sunday-services", "worship-nights", "conferences-crusades", "youth-young-adults", "community-outreach"));
		return m;
	}

	public static final Set<String> SECTORS = SUBCATEGORIES.keySet();

	/** Null/blank means "not chosen" (automatic placement). Unknown values are rejected. */
	public static String cleanSector(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String s = raw.trim().toLowerCase(Locale.ROOT);
		if (!SECTORS.contains(s)) {
			throw ApiException.bad("Unknown sector. Choose Events, Restaurants, Services, Shops or Churches.");
		}
		return s;
	}

	/** Sub-category must belong to the chosen sector (or to any sector when no sector is chosen). */
	public static String cleanSubCategory(String sector, String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String s = raw.trim().toLowerCase(Locale.ROOT);
		if (sector != null) {
			if (!SUBCATEGORIES.get(sector).contains(s)) {
				throw ApiException.bad("That sub-category does not belong to the chosen sector.");
			}
			return s;
		}
		for (List<String> subs : SUBCATEGORIES.values()) {
			if (subs.contains(s)) {
				return s;
			}
		}
		throw ApiException.bad("Unknown sub-category.");
	}

	private static final List<String> RESTAURANT_WORDS = List.of(
			"restaurant", "lounge", "bistro", "fine dining", "dining", "café", "cafe", "coffee", "bakery", "grill",
			"steakhouse", "eatery", "diner", "shisanyama", "chisa nyama", "reservations");
	private static final List<String> BEAUTY_WORDS = List.of("barber", "salon", "braid", "nail", "lash", "makeup", "make-up", "hair");
	private static final List<String> CATERING_WORDS = List.of("catering", "caterer", "decor", "décor");

	private static boolean hasAny(String text, List<String> words) {
		for (String w : words) {
			if (text.contains(w)) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Sector for a shop row: the owner's stored choice, otherwise a backwards-compatible guess from
	 * the shop type and wording so older profiles slot into the right sector automatically.
	 */
	public static String effectiveSector(String stored, String shopType, String name, String bio) {
		if (stored != null && SECTORS.contains(stored)) {
			return stored;
		}
		String type = shopType == null ? "" : shopType.toUpperCase(Locale.ROOT);
		String text = ((name == null ? "" : name) + " " + (bio == null ? "" : bio)).toLowerCase(Locale.ROOT);
		if ("SERVICES".equals(type) || "CATERING".equals(type)) {
			return SERVICES;
		}
		if ("FOOD_MENU".equals(type)) {
			return hasAny(text, RESTAURANT_WORDS) ? RESTAURANTS : SHOPS;
		}
		return SHOPS;
	}

	/** Best-effort sub-category when the owner has not chosen one (used by ?subCategory= filtering). */
	public static String effectiveSubCategory(String sector, String stored, String shopType, String name, String bio) {
		if (stored != null && !stored.isBlank() && SUBCATEGORIES.getOrDefault(sector, List.of()).contains(stored)) {
			return stored;
		}
		String type = shopType == null ? "" : shopType.toUpperCase(Locale.ROOT);
		String text = ((name == null ? "" : name) + " " + (bio == null ? "" : bio)).toLowerCase(Locale.ROOT);
		switch (sector) {
			case SERVICES:
				if (hasAny(text, List.of("transport", "shuttle", "logistics", "courier", "chauffeur"))) return "transport-logistics";
				if ("CATERING".equals(type) || hasAny(text, CATERING_WORDS)) return "catering-decor";
				if (hasAny(text, BEAUTY_WORDS)) return "beauty-hair";
				if (hasAny(text, List.of("dj", "photo", "video", " mc", "mc ", "sound"))) return "events-media";
				return "home-everyday";
			case RESTAURANTS:
				if (hasAny(text, List.of("shisanyama", "chisa nyama", "braai"))) return "shisanyama";
				if (hasAny(text, List.of("lounge", "bar", "cocktail", "pub"))) return "lounges-bars";
				if (hasAny(text, List.of("café", "cafe", "coffee", "bakery", "cake", "pastry"))) return "cafes-bakeries";
				if (hasAny(text, List.of("fine dining", "bistro", "steakhouse"))) return "fine-dining";
				return "fast-casual";
			case SHOPS:
				if (hasAny(text, List.of("event supplies", "party supplies", "balloon"))) return "event-supplies";
				if (hasAny(text, List.of("beauty product", "skincare", "cosmetic", "perfume"))) return "beauty-hair";
				if (hasAny(text, List.of("tech", "phone", "laptop", "gadget", "electronic"))) return "tech-phones";
				if ("FOOD_MENU".equals(type) || hasAny(text, List.of("cake", "kota", "snack", "treat", "bake", "food"))) return "food-treats";
				if (hasAny(text, List.of("fashion", "streetwear", "clothing", "sneaker", "thrift", "merch"))) return "fashion-streetwear";
				return "home-decor";
			case CHURCHES:
				return "sunday-services";
			default:
				return null;
		}
	}
}
