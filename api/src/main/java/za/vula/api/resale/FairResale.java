package za.vula.api.resale;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import za.vula.api.domain.WaitlistEntry;

/** Fair resale and waiting-list rules, kept pure so they are easy to test. */
public final class FairResale {
	public static final BigDecimal MAX_MARKUP_PCT = BigDecimal.TEN;
	public static final int PRIMARY_FLASH_MINUTES = 30;
	public static final int RESALE_FIRST_DIBS_MINUTES = 15;

	private FairResale() {}

	/** Highest asking price: face value plus the organiser's allowed markup (0 to 10%). */
	public static BigDecimal cap(BigDecimal face, BigDecimal markupPct) {
		BigDecimal pct = markupPct == null ? BigDecimal.ZERO : markupPct.max(BigDecimal.ZERO).min(MAX_MARKUP_PCT);
		return face.multiply(BigDecimal.ONE.add(pct.movePointLeft(2))).setScale(2, RoundingMode.HALF_UP);
	}

	public static String capMessage(BigDecimal cap, BigDecimal markupPct) {
		return markupPct == null || markupPct.signum() == 0
				? "Fan resale is at face value: R" + cap + " at most"
				: "Asking price cannot exceed R" + cap + " (" + markupPct.stripTrailingZeros().toPlainString() + "% above face)";
	}

	public static BigDecimal checkMarkup(BigDecimal pct) {
		if (pct == null || pct.signum() < 0 || pct.compareTo(MAX_MARKUP_PCT) > 0) {
			throw za.vula.api.common.ApiException.bad("Resale markup must be between 0% and 10%");
		}
		return pct.setScale(2, RoundingMode.HALF_UP);
	}

	/** Tickets of a type that are held for waiting-list people (other than {@code user}) whose window is still open. */
	public static int heldForOthers(List<WaitlistEntry> openOffers, UUID user, OffsetDateTime now) {
		int n = 0;
		for (WaitlistEntry w : openOffers) {
			if ("notified".equals(w.getStatus()) && w.getFlashWindowExpires() != null && w.getFlashWindowExpires().isAfter(now)
					&& !w.getUserId().equals(user)) n++;
		}
		return n;
	}

	/** How many more people to offer freed tickets to. */
	public static int toOffer(int available, int openOffers, int waiting) {
		return Math.max(0, Math.min(available - openOffers, waiting));
	}

	public static boolean firstDibsBlocks(UUID reservedFor, OffsetDateTime reservedUntil, UUID buyer, OffsetDateTime now) {
		return reservedFor != null && reservedUntil != null && now.isBefore(reservedUntil) && !reservedFor.equals(buyer);
	}
}
