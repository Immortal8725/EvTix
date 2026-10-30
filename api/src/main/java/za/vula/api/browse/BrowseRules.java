package za.vula.api.browse;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;

/** Pure rules for the browse page filters. All "tonight" and "this weekend" maths runs in Africa/Johannesburg. */
public final class BrowseRules {
	public static final ZoneId SA = ZoneId.of("Africa/Johannesburg");
	public static final int MAX_PAGE_SIZE = 48;
	public static final List<Integer> RADII = List.of(5, 10, 25, 50);

	private BrowseRules() {
	}

	/** A half-open time window [start, end). end may be null (open-ended). */
	public record Window(OffsetDateTime start, OffsetDateTime end) {
		public boolean contains(OffsetDateTime t) {
			if (t == null) return false;
			if (start != null && t.isBefore(start)) return false;
			return end == null || t.isBefore(end);
		}
	}

	/**
	 * when = tonight | weekend | null. from/to are SA calendar dates (inclusive). Tonight runs from now until 04:00
	 * the next morning. The weekend runs Friday 17:00 to Monday 00:00; during the weekend it starts now.
	 */
	public static Window window(String when, LocalDate from, LocalDate to, OffsetDateTime nowUtc) {
		ZonedDateTime now = nowUtc.atZoneSameInstant(SA);
		if ("tonight".equalsIgnoreCase(when)) {
			LocalDate day = now.getHour() < 4 ? now.toLocalDate() : now.toLocalDate().plusDays(1);
			return new Window(nowUtc, day.atTime(LocalTime.of(4, 0)).atZone(SA).toOffsetDateTime());
		}
		if ("weekend".equalsIgnoreCase(when)) {
			LocalDate today = now.toLocalDate();
			int dow = now.getDayOfWeek().getValue(); // Mon=1 .. Sun=7
			LocalDate friday = dow >= 5 ? today.minusDays(dow - 5) : today.plusDays(5 - dow);
			ZonedDateTime start = friday.atTime(17, 0).atZone(SA);
			ZonedDateTime end = friday.plusDays(3).atStartOfDay(SA);
			OffsetDateTime s = now.isAfter(start) ? nowUtc : start.toOffsetDateTime();
			return new Window(s, end.toOffsetDateTime());
		}
		if (from != null || to != null) {
			OffsetDateTime s = from == null ? nowUtc : from.atStartOfDay(SA).toOffsetDateTime();
			if (s.isBefore(nowUtc)) s = nowUtc;
			OffsetDateTime e = to == null ? null : to.plusDays(1).atStartOfDay(SA).toOffsetDateTime();
			return new Window(s, e);
		}
		return new Window(nowUtc, null);
	}

	static boolean isWeekendDay(DayOfWeek d) {
		return d == DayOfWeek.SATURDAY || d == DayOfWeek.SUNDAY;
	}

	/** Lowest live price across active ticket types, or null if the event has none. */
	public static BigDecimal fromPrice(List<TicketType> types) {
		BigDecimal min = null;
		for (TicketType t : types) {
			if (!t.isActive() || t.getPrice() == null) continue;
			if (min == null || t.getPrice().compareTo(min) < 0) min = t.getPrice();
		}
		return min;
	}

	public static boolean isFree(List<TicketType> types) {
		BigDecimal p = fromPrice(types);
		return p != null && p.signum() == 0;
	}

	/** True when any active ticket type is priced inside [min, max] (either bound may be null). */
	public static boolean inPriceRange(List<TicketType> types, BigDecimal min, BigDecimal max) {
		if (min == null && max == null) return true;
		for (TicketType t : types) {
			if (!t.isActive() || t.getPrice() == null) continue;
			if (min != null && t.getPrice().compareTo(min) < 0) continue;
			if (max != null && t.getPrice().compareTo(max) > 0) continue;
			return true;
		}
		return false;
	}

	/** Students only: the event is student-gated, or it sells a student-only ticket. */
	public static boolean forStudents(Event e, List<TicketType> types) {
		if (e.isStudentGated()) return true;
		return types.stream().anyMatch(t -> t.isActive() && t.isStudentOnly());
	}

	public static boolean onCampus(Event e, String campus) {
		if (campus == null || campus.isBlank()) return true;
		return e.getCampus() != null && e.getCampus().trim().equalsIgnoreCase(campus.trim());
	}

	/** Snap a requested radius to the nearest supported chip (5, 10, 25, 50 km). */
	public static int snapRadius(Double km) {
		if (km == null) return 10;
		int best = RADII.get(0);
		for (int r : RADII) if (Math.abs(r - km) < Math.abs(best - km)) best = r;
		return best;
	}

	public static int pageSize(Integer size) {
		if (size == null || size < 1) return 24;
		return Math.min(size, MAX_PAGE_SIZE);
	}
}
