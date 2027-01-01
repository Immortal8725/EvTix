package za.vula.api.shop;

import java.util.Locale;

/** Who can see a post. */
public final class PostAudience {
	private PostAudience() {}

	public static final String PUBLIC = "PUBLIC";
	public static final String FOLLOWERS = "FOLLOWERS";
	public static final String CLOSE_FRIENDS = "CLOSE_FRIENDS";
	public static final String ONLY_SHOW = "ONLY_SHOW";
	public static final String DONT_SHOW = "DONT_SHOW";
	public static final String ONLY_ME = "ONLY_ME";

	public static boolean known(String a) {
		return PUBLIC.equals(a) || FOLLOWERS.equals(a) || CLOSE_FRIENDS.equals(a) || ONLY_SHOW.equals(a)
				|| DONT_SHOW.equals(a) || ONLY_ME.equals(a);
	}

	/** Normalises client input. Null or blank means "not sent". */
	public static String parse(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String a = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
		if ("FRIENDS".equals(a) || "FOLLOWERS_ONLY".equals(a)) a = FOLLOWERS;
		if ("CLOSE_FRIENDS_ONLY".equals(a)) a = CLOSE_FRIENDS;
		if ("PRIVATE".equals(a)) a = ONLY_ME;
		if (!known(a)) {
			throw za.vula.api.common.ApiException.bad("Choose who can see your post.");
		}
		return a;
	}

	/**
	 * SQL that is true when the viewer may see the post in alias {@code a}.
	 * The viewer is {@code :viewerId} (text uuid or null), the same parameter the post queries already bind.
	 * The author always sees their own post.
	 */
	public static String visible(String a) {
		String v = "CAST(NULLIF(CAST(:viewerId AS text), '') AS uuid)";
		return "(" + a + ".author_user_id = " + v
			+ " OR " + a + ".audience = 'PUBLIC'"
			+ " OR (" + a + ".audience = 'DONT_SHOW' AND NOT EXISTS (SELECT 1 FROM social_post_audience_users avx WHERE avx.post_id = " + a + ".id AND avx.user_id = " + v + " AND avx.kind = 'EXCLUDE'))"
			+ " OR (" + a + ".audience = 'FOLLOWERS' AND EXISTS (SELECT 1 FROM user_follows avf WHERE avf.follower_id = " + v + " AND avf.following_id = " + a + ".author_user_id AND avf.status = 'ACCEPTED'))"
			+ " OR (" + a + ".audience = 'CLOSE_FRIENDS' AND EXISTS (SELECT 1 FROM close_friends avc WHERE avc.owner_id = " + a + ".author_user_id AND avc.friend_id = " + v + "))"
			+ " OR (" + a + ".audience = 'ONLY_SHOW' AND EXISTS (SELECT 1 FROM social_post_audience_users avi WHERE avi.post_id = " + a + ".id AND avi.user_id = " + v + " AND avi.kind = 'INCLUDE'))"
			+ ")";
	}

	/** A post is visible, and if it reposts another post, that original must be visible too (a repost never widens the audience). */
	public static String visibleWithOriginal(String a, String original) {
		return "(" + visible(a) + " AND (" + a + ".repost_of_post_id IS NULL OR " + original + ".id IS NULL OR " + visible(original) + "))";
	}

	public static final String FILTER = " AND " + visibleWithOriginal("p", "rp");
}
