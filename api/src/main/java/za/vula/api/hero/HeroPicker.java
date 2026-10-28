package za.vula.api.hero;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.regex.Pattern;
import za.vula.api.domain.Event;

/**
 * Picks the home-page hero slides: featured events first (by rank, then date), topped up with the soonest
 * upcoming published events that have a poster. Pure logic so it is easy to test; no database calls.
 */
public final class HeroPicker {
	public static final int MAX = 5;
	private static final Pattern JUNK = Pattern.compile("^(test|testing|demo|asdf|qwerty|lorem|xxx+|aaa+|sample|dummy)\\b",
			Pattern.CASE_INSENSITIVE);

	private HeroPicker() {}

	public static boolean isFeaturedNow(Event e, OffsetDateTime now) {
		return e.isFeatured() && (e.getFeaturedUntil() == null || e.getFeaturedUntil().isAfter(now));
	}

	public static boolean eligible(Event e, OffsetDateTime now) {
		if (!"published".equals(e.getStatus())) return false;
		if (e.isSoldOut()) return false;
		String country = e.getCountry() == null ? "ZA" : e.getCountry();
		if (!"ZA".equalsIgnoreCase(country)) return false;
		String poster = e.getBannerImageUrl();
		if (poster == null || poster.isBlank()) return false;
		OffsetDateTime end = e.getEndDateTime() != null ? e.getEndDateTime() : e.getStartDateTime();
		if (end == null || !end.isAfter(now)) return false;
		return !junk(e.getTitle()) && !junk(e.getVenueName());
	}

	static boolean junk(String s) {
		String t = s == null ? "" : s.trim();
		return t.length() < 3 || JUNK.matcher(t).find();
	}

	public static List<Event> pick(List<Event> candidates, OffsetDateTime now) {
		Comparator<Event> soonest = Comparator.comparing(Event::getStartDateTime, Comparator.nullsLast(Comparator.naturalOrder()));
		List<Event> ok = candidates.stream().filter(e -> eligible(e, now)).toList();
		LinkedHashSet<Event> out = new LinkedHashSet<>();
		ok.stream().filter(e -> isFeaturedNow(e, now))
				.sorted(Comparator.comparingInt(Event::getFeaturedRank).thenComparing(soonest))
				.limit(MAX).forEach(out::add);
		ok.stream().sorted(soonest).filter(e -> !out.contains(e)).limit(MAX - out.size()).forEach(out::add);
		return new ArrayList<>(out);
	}
}
