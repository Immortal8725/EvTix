package za.vula.api.rewards;

import java.util.List;
import java.util.Map;

/** Points: what earns them and what the tiers are. Pure, so the numbers are unit-tested. */
public final class RewardRules {
	private RewardRules() {
	}

	public static final int ATTEND = 50;
	public static final int REFERRAL = 100;
	public static final int GROUP_LEADER = 25;

	public static int points(String reason) {
		return switch (reason) {
			case "attend" -> ATTEND;
			case "referral" -> REFERRAL;
			case "group_leader" -> GROUP_LEADER;
			default -> throw new IllegalArgumentException("Unknown reward " + reason);
		};
	}

	public static String note(String reason, String title) {
		return switch (reason) {
			case "attend" -> "Went to " + title;
			case "referral" -> "A friend you invited bought for " + title;
			case "group_leader" -> "Got the group together for " + title;
			default -> title;
		};
	}

	private static final List<Map.Entry<Integer, String>> TIERS = List.of(Map.entry(1000, "Legend"), Map.entry(500, "Regular"), Map.entry(150, "Jol-goer"),
			Map.entry(0, "Newbie"));

	public static String tier(int total) {
		return TIERS.stream().filter(t -> total >= t.getKey()).findFirst().orElseThrow().getValue();
	}

	/** Points to the next tier, or 0 at the top. */
	public static int toNext(int total) {
		int next = 0;
		for (var t : TIERS) {
			if (t.getKey() > total) {
				next = t.getKey();
			}
		}
		return next == 0 ? 0 : next - total;
	}

	/** Friends only show if both people have switched "friends going" on. First names only, never phone numbers. */
	public static boolean showFriend(boolean viewerOptIn, boolean friendOptIn) {
		return viewerOptIn && friendOptIn;
	}
}
