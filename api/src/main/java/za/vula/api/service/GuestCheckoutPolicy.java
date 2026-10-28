package za.vula.api.service;

import za.vula.api.domain.Event;

/**
 * Who may buy with just a phone number and a one-time code, without a full sign-in first.
 * High-demand sales (waiting room, drop queue, big on-sale) and campus-only events still need a signed-in account,
 * so the queue, bot checks and student checks keep working.
 */
public final class GuestCheckoutPolicy {
	private GuestCheckoutPolicy() {
	}

	/** Null when a guest may buy; otherwise the reason to show. */
	public static String refusal(Event e) {
		if (e == null) {
			return "Event not found";
		}
		if (e.isQueueEnabled() || e.isBigOnsale()) {
			return "This is a high-demand sale. Sign in and join the waiting room to buy.";
		}
		if (e.isStudentGated()) {
			return "This is a campus-only event. Sign in with your student account to buy.";
		}
		return null;
	}
}
