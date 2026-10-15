package za.vula.api.privacy;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Pure rules for POPIA deletion requests, kept apart from the database so they can be unit tested. */
public final class DeletionRules {
	private DeletionRules() {}

	/** Phone column is 15 characters; the placeholder stays unique per user and can never be a real number. */
	public static String placeholderPhone(UUID userId) {
		return "del" + userId.toString().replace("-", "").substring(0, 12);
	}

	public static boolean isPlaceholderPhone(String phone) {
		return phone != null && phone.startsWith("del");
	}

	/** Reasons a super admin cannot process the request yet. Empty means it is safe to anonymise. */
	public static List<String> blockers(long upcomingTickets, long unpaidPayouts, long liveEvents) {
		List<String> out = new ArrayList<>();
		if (upcomingTickets > 0) {
			out.add(upcomingTickets + " ticket(s) for upcoming events: transfer or refund them first");
		}
		if (unpaidPayouts > 0) {
			out.add(unpaidPayouts + " organiser payout(s) not yet paid: settle them first");
		}
		if (liveEvents > 0) {
			out.add(liveEvents + " published upcoming event(s): cancel or hand them over first");
		}
		return out;
	}
}
