package za.vula.api.split;

import java.time.Duration;
import java.time.OffsetDateTime;

/**
 * What happens to a split once its payment deadline passes.
 * Nobody paid: every held seat goes back on sale at once.
 * Someone paid: each unpaid seat becomes an open seat for the group's circle for a short window, then goes back on sale.
 */
public final class SplitDeadlineRules {
	public static final String GROUP_OPEN = "open";
	public static final String GROUP_CIRCLE = "circle";
	public static final String GROUP_CLOSED = "closed";
	public static final String GROUP_EXPIRED = "expired";
	public static final String SEAT_CIRCLE = "circle";
	public static final String SEAT_RELEASED = "released";

	public static final int DEFAULT_CIRCLE_MINUTES = 120;

	public enum AtDeadline { RELEASE_ALL, OFFER_CIRCLE, CLOSE }

	private SplitDeadlineRules() {}

	public static boolean paid(String memberStatus) {
		return "paid".equals(memberStatus) || "claimed".equals(memberStatus);
	}

	public static boolean finished(String memberStatus) {
		return paid(memberStatus) || SEAT_RELEASED.equals(memberStatus);
	}

	/** Decide once, when an open group's deadline passes. */
	public static AtDeadline atDeadline(int paidSeats, int unpaidSeats) {
		if (unpaidSeats <= 0) {
			return AtDeadline.CLOSE;
		}
		return paidSeats <= 0 ? AtDeadline.RELEASE_ALL : AtDeadline.OFFER_CIRCLE;
	}

	/** Circle window in minutes, kept between 15 minutes and 12 hours. */
	public static Duration circleWindow(int minutes) {
		int m = minutes <= 0 ? DEFAULT_CIRCLE_MINUTES : Math.max(15, Math.min(720, minutes));
		return Duration.ofMinutes(m);
	}

	public static boolean pastDeadline(OffsetDateTime deadline, OffsetDateTime now) {
		return deadline != null && !now.isBefore(deadline);
	}

	/** An unpaid order is still in flight, so the seat is not ours to release yet. */
	public static boolean orderLive(String orderStatus) {
		return "held".equals(orderStatus) || "payment_pending".equals(orderStatus);
	}

	/**
	 * The group still holds this seat in stock only while no order was opened for it.
	 * Once an order was opened the seat moved onto that order, and the order reaper returns it to stock.
	 */
	public static boolean groupHoldsSeat(java.util.UUID orderId) {
		return orderId == null;
	}

	/** Whether a seat can still be paid for: before the deadline, or inside its circle window. */
	public static boolean canStillPay(String groupStatus, String memberStatus, OffsetDateTime deadline,
			OffsetDateTime circleUntil, OffsetDateTime now) {
		if (finished(memberStatus)) {
			return false;
		}
		if (GROUP_OPEN.equals(groupStatus)) {
			return !pastDeadline(deadline, now);
		}
		if (GROUP_CIRCLE.equals(groupStatus)) {
			return SEAT_CIRCLE.equals(memberStatus) && circleUntil != null && now.isBefore(circleUntil);
		}
		return false;
	}
}
