package za.vula.api.attendance;

import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/** Pure rules for recurring events: which session start times fall inside the rolling window. */
public final class SeriesRules {
	public static final ZoneId SAST = ZoneId.of("Africa/Johannesburg");
	/** Sessions are generated this far ahead, never infinitely. A nightly job rolls the window on. */
	public static final int WINDOW_WEEKS = 8;
	public static final int MAX_SESSIONS = 120;
	/** Check-in opens this long before a session starts, and stays open this long after it ends. */
	public static final Duration OPENS_BEFORE = Duration.ofMinutes(60);
	public static final Duration CLOSES_AFTER = Duration.ofMinutes(30);
	public static final Set<String> RULES = Set.of("none", "daily", "weekly", "dates");

	private SeriesRules() {}

	/**
	 * Start times from the first occurrence up to min(until, now + window). Wall-clock time is kept in SAST,
	 * so a 18:00 class stays at 18:00. Custom dates reuse the first session's time of day.
	 */
	public static List<OffsetDateTime> occurrences(String rule, OffsetDateTime first, LocalDate until, String dates,
			OffsetDateTime now) {
		List<OffsetDateTime> out = new ArrayList<>();
		if (first == null || rule == null) return out;
		ZonedDateTime start = first.atZoneSameInstant(SAST);
		LocalDate today = now.atZoneSameInstant(SAST).toLocalDate();
		LocalDate floor = today.minusDays(1);
		LocalDate horizon = today.plusWeeks(WINDOW_WEEKS);
		LocalDate last = until == null || until.isAfter(horizon) ? horizon : until;
		switch (rule) {
			case "daily", "weekly" -> {
				int stepDays = "daily".equals(rule) ? 1 : 7;
				long age = Math.max(0, ChronoUnit.DAYS.between(start.toLocalDate(), floor));
				long firstStep = (age + stepDays - 1) / stepDays;
				for (ZonedDateTime t = start.plusDays(firstStep * stepDays); !t.toLocalDate().isAfter(last) && out.size() < MAX_SESSIONS; t = t.plusDays(stepDays)) {
					out.add(t.toOffsetDateTime());
				}
			}
			case "dates" -> {
				TreeSet<LocalDate> set = new TreeSet<>();
				set.add(start.toLocalDate());
				if (dates != null) {
					for (String d : dates.split(",")) {
						try {
							set.add(LocalDate.parse(d.trim()));
						} catch (Exception ignored) {
							// skip bad dates; the controller validates input
						}
					}
				}
				for (LocalDate d : set) {
					if (d.isAfter(last) || out.size() >= MAX_SESSIONS) break;
					if (d.isBefore(start.toLocalDate()) || d.isBefore(floor)) continue;
					out.add(start.with(d).toOffsetDateTime());
				}
			}
			default -> out.add(first);
		}
		return out;
	}

	public static Duration length(OffsetDateTime start, OffsetDateTime end) {
		if (start == null || end == null || !end.isAfter(start)) return Duration.ofHours(2);
		Duration d = Duration.between(start, end);
		// A multi-week exhibition's "end" is the series end, not each session's; cap one session at a day.
		return d.compareTo(Duration.ofHours(24)) > 0 ? Duration.ofHours(24) : d;
	}

	public static int percent(int attended, int held) {
		return held <= 0 ? 0 : (int) Math.round(attended * 100.0 / held);
	}
}
