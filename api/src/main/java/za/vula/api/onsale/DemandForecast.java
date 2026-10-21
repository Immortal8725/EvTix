package za.vula.api.onsale;

/**
 * Simple, explainable demand forecast. Each signal is turned into "expected buyers in the first minutes" and compared
 * with the tickets on offer. A score of 1.0 means the opening rush is likely to equal the whole capacity.
 */
public final class DemandForecast {
	public record Signals(long interested, long waitlist, long pageViews, long followers, long pastBuyers, int capacity) {}

	/** Share of each signal that historically turns into an opening-minute buyer (conservative guesses, tune with data). */
	static final double INTERESTED = 0.6, WAITLIST = 0.9, VIEWS = 0.05, FOLLOWERS = 0.15, PAST = 0.25;
	public static final double HOT = 1.0;

	private DemandForecast() {}

	public static double expectedRush(Signals s) {
		return s.interested() * INTERESTED + s.waitlist() * WAITLIST + s.pageViews() * VIEWS + s.followers() * FOLLOWERS
				+ s.pastBuyers() * PAST;
	}

	public static double score(Signals s) {
		return Math.round(expectedRush(s) / Math.max(1, s.capacity()) * 100) / 100.0;
	}

	/** Hot when the rush is likely to beat capacity, or simply large (over 2 000 people) whatever the capacity. */
	public static boolean hot(Signals s) {
		return score(s) >= HOT || expectedRush(s) >= 2000;
	}

	/** Admission rate for an auto-flagged event: drain the expected rush over about 10 minutes, 60 to 3 000 a minute. */
	public static int suggestedRate(Signals s) {
		return (int) Math.max(60, Math.min(3000, Math.ceil(expectedRush(s) / 10)));
	}
}
