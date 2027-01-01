package za.vula.api.common;

import java.util.regex.Pattern;

/** Public GETs. Split and stokvel detail are not on this list. */
public final class HttpAccess {
	public static final String[] PUBLIC_GET = {
			"/api/v1/status",
			"/api/v1/resale",
			"/api/v1/resale/**",
			"/api/v1/promos/validate",
			"/api/v1/meta",
			"/api/v1/venues/**",
			"/api/v1/profiles/**",
			"/api/v1/users/**",
			"/api/v1/communities",
			"/api/v1/communities/**",
			"/api/v1/squads/join/**",
			"/api/v1/blog",
			"/api/v1/blog/**",
			"/api/v1/organiser-reviews/*",
			"/api/v1/public/events",
			"/api/v1/jobs",
			"/api/v1/jobs/**",
			"/api/v1/events/*/drinks",
			"/api/v1/events/*/memories",
			"/api/v1/crew",
			"/api/v1/crew/needs",
			"/api/v1/crew/needs/**",
			"/api/v1/embed/**",
			"/api/v1/memories/*/photo",
			"/api/v1/media/**",
			"/api/v1/o/**",
			"/api/v1/transfers/*",
			"/api/v1/shops",
			"/api/v1/shops/*",
			"/api/v1/posts",
			"/api/v1/posts/*",
			"/api/v1/posts/*/comments",
			"/api/v1/social/posts",
			"/api/v1/social/posts/*",
			"/api/v1/social/posts/*/comments",
			"/api/v1/posts/feed",
			"/api/v1/organizer/tiers/plans",
			"/api/v1/stories",
			"/api/v1/rsvp/shop/*",
			"/api/v1/rsvp/*",
			"/api/v1/rsvp/*/ratings",
			"/api/v1/organizers/*/rating-summary"
	};

	private HttpAccess() {}

	public static boolean openGet(String path) {
		if (path == null) {
			return false;
		}
		if ("/api/v1/stokvels".equals(path) || "/api/v1/events".equals(path)) {
			return true;
		}
		if (path.startsWith("/api/v1/events/")) {
			return true;
		}
		for (String pattern : PUBLIC_GET) {
			if (ant(pattern, path)) {
				return true;
			}
		}
		return false;
	}

	static boolean ant(String pattern, String path) {
		String regex = pattern.replace(".", "\\.").replace("**", "§").replace("*", "[^/]*").replace("§", ".*");
		return Pattern.matches(regex, path);
	}
}
