package za.vula.api.campus;

import java.util.ArrayList;
import java.util.List;

/** Aggregate-only attendance insights. POPIA: no names or student numbers, and any group under 5 people is hidden. */
public final class InsightRules {
	public static final int MIN_GROUP = 5;

	private InsightRules() {}

	public record Point(String label, int registered, int attended) {}

	/** Counts below the minimum group size are suppressed (null) so nobody can be singled out. */
	public static Integer safe(int n) {
		return n < MIN_GROUP ? null : n;
	}

	public static int rate(int attended, int registered) {
		return registered <= 0 ? 0 : Math.round(100f * attended / registered);
	}

	/** "up", "down" or "steady": compares the last three points with the three before. */
	public static String trend(List<Point> points) {
		if (points.size() < 4) return "steady";
		int n = points.size();
		int k = Math.min(3, n / 2);
		double recent = avg(points.subList(n - k, n));
		double before = avg(points.subList(n - 2 * k, n - k));
		if (recent > before * 1.1) return "up";
		if (recent < before * 0.9) return "down";
		return "steady";
	}

	private static double avg(List<Point> p) {
		return p.stream().mapToInt(Point::attended).average().orElse(0);
	}

	/** Warnings for sessions under 50% of RSVPs, or under 60% of the series average. */
	public static List<String> warnings(List<Point> points) {
		List<String> out = new ArrayList<>();
		double mean = avg(points);
		for (Point p : points) {
			if (p.registered() >= MIN_GROUP && rate(p.attended(), p.registered()) < 50) {
				out.add(p.label() + ": only " + rate(p.attended(), p.registered()) + "% of RSVPs came");
			} else if (points.size() >= 3 && mean >= MIN_GROUP && p.attended() < mean * 0.6) {
				out.add(p.label() + ": attendance well below the usual");
			}
		}
		return out;
	}
}
