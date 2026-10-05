package za.vula.api.organiser;

import java.time.OffsetDateTime;

/** A sealed ticket stays visible, but its scannable code stays hidden until unseal. */
public final class SealRules {
	public static final String SEALED_MESSAGE = "This ticket is still sealed";

	private SealRules() {}

	public static OffsetDateTime unsealsAt(OffsetDateTime doors, Integer hoursBefore) {
		if (doors == null || hoursBefore == null || hoursBefore < 0) {
			return null;
		}
		return doors.minusHours(hoursBefore);
	}

	public static OffsetDateTime effective(OffsetDateTime ticketUnseals, OffsetDateTime doors, Integer hoursBefore) {
		OffsetDateTime fromEvent = unsealsAt(doors, hoursBefore);
		if (fromEvent == null) {
			return ticketUnseals;
		}
		if (ticketUnseals == null) {
			return fromEvent;
		}
		return ticketUnseals.isAfter(fromEvent) ? ticketUnseals : fromEvent;
	}

	public static boolean showCode(OffsetDateTime unsealsAt, OffsetDateTime now) {
		return unsealsAt == null || now == null || !now.isBefore(unsealsAt);
	}

	public record Decision(boolean allowed, String message) {}

	public static Decision gate(OffsetDateTime unsealsAt, OffsetDateTime now) {
		if (showCode(unsealsAt, now)) {
			return new Decision(true, null);
		}
		return new Decision(false, SEALED_MESSAGE);
	}
}
