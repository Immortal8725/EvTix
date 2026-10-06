package za.vula.api.brand;

import java.util.Locale;
import za.vula.api.common.ApiException;

/** Saved appearance. Gold is the default. Navy is the only other choice. */
public final class BrandTheme {
	public static final String GOLD = "gold";
	public static final String NAVY = "navy";

	private BrandTheme() {
	}

	/** Null or blank leaves the stored value alone. Anything else must be gold or navy. */
	public static String canonical(String raw) {
		if (raw == null) {
			return null;
		}
		String value = raw.trim().toLowerCase(Locale.ROOT);
		if (value.isEmpty()) {
			return null;
		}
		if (GOLD.equals(value) || NAVY.equals(value)) {
			return value;
		}
		throw ApiException.bad("Theme is gold or navy");
	}

	public static String orGold(String raw) {
		String value = canonical(raw);
		return value == null ? GOLD : value;
	}
}
