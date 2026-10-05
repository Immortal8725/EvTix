package za.vula.api.organiser;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** One seat, one hold. A second buyer is refused until the hold expires or the seat is free. */
public final class SeatHold {
	public static final String DOUBLE_SOLD = "Seat cannot be double-sold";

	private SeatHold() {}

	public record Seat(String id, String status, OffsetDateTime holdExpiresAt) {}

	public static boolean free(String status, OffsetDateTime holdExpiresAt, OffsetDateTime now) {
		if (status == null) {
			return false;
		}
		if ("sold".equals(status)) {
			return false;
		}
		if ("held".equals(status)) {
			return holdExpiresAt != null && now != null && !holdExpiresAt.isAfter(now);
		}
		return "available".equals(status);
	}

	public static List<Seat> hold(List<Seat> seats, List<String> wanted, OffsetDateTime now, int holdSeconds) {
		Map<String, Seat> byId = new LinkedHashMap<>();
		if (seats != null) {
			for (Seat seat : seats) {
				byId.put(seat.id(), seat);
			}
		}
		if (wanted != null) {
			for (String id : wanted) {
				Seat seat = byId.get(id);
				if (seat == null || !free(seat.status(), seat.holdExpiresAt(), now)) {
					throw new IllegalStateException(DOUBLE_SOLD);
				}
			}
		}
		OffsetDateTime until = now.plusSeconds(Math.max(holdSeconds, 1));
		List<Seat> next = new ArrayList<>();
		for (Seat seat : byId.values()) {
			if (wanted != null && wanted.contains(seat.id())) {
				next.add(new Seat(seat.id(), "held", until));
			} else {
				next.add(seat);
			}
		}
		return next;
	}

	public static List<Seat> sell(List<Seat> seats, List<String> wanted) {
		List<Seat> next = new ArrayList<>();
		if (seats == null) {
			return next;
		}
		for (Seat seat : seats) {
			if (wanted != null && wanted.contains(seat.id())) {
				if ("sold".equals(seat.status()) || !("held".equals(seat.status()) || "available".equals(seat.status()))) {
					throw new IllegalStateException(DOUBLE_SOLD);
				}
				next.add(new Seat(seat.id(), "sold", null));
			} else {
				next.add(seat);
			}
		}
		return next;
	}
}
