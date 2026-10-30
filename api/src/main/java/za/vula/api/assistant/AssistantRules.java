package za.vula.api.assistant;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** The organiser assistant's deterministic brain: used on its own without an LLM key, and to sanity-check the LLM. */
public final class AssistantRules {
	private AssistantRules() {
	}

	public record Draft(String title, String category, String city, String venue, String when, String lineup, String vibe) {
	}

	public static String description(Draft d) {
		StringBuilder b = new StringBuilder();
		b.append(d.title()).append(" lands at ").append(nz(d.venue(), "a venue to be announced")).append(", ").append(nz(d.city(), "South Africa"));
		if (!blank(d.when())) {
			b.append(" on ").append(d.when());
		}
		b.append(". ");
		if (!blank(d.lineup())) {
			b.append("On the line-up: ").append(d.lineup().trim()).append(". ");
		}
		b.append(switch (lower(d.category())) {
			case "amapiano", "music", "party", "festival" -> "Expect big sound, a packed floor and a night you'll talk about all week. ";
			case "gospel", "church", "faith" -> "Come for worship, fellowship and an uplifting evening together. ";
			case "comedy" -> "Bring friends and prepare to laugh until it hurts. ";
			case "sport", "sports" -> "Grab your colours and come make some noise. ";
			case "campus", "student" -> "Made for students: easy to get to, easy on the pocket. ";
			default -> "Come early, bring your people and enjoy it. ";
		});
		if (!blank(d.vibe())) {
			b.append("Vibe: ").append(d.vibe().trim()).append(". ");
		}
		b.append("Tickets are on Azantix: pay with Capitec Pay, PayShap, EFT or card, and your QR works even with no signal at the gate.");
		return b.toString();
	}

	public static List<String> posterLines(Draft d) {
		List<String> out = new ArrayList<>();
		out.add(d.title().toUpperCase(Locale.ROOT));
		if (!blank(d.lineup())) {
			out.add(d.lineup().trim());
		}
		out.add(String.join(" · ", List.of(nz(d.when(), "Date TBA"), nz(d.venue(), "Venue TBA"), nz(d.city(), "SA"))));
		out.add("Tickets on Azantix");
		return out;
	}

	public record PriceSuggestion(BigDecimal low, BigDecimal suggested, BigDecimal high, int comparables, String reason) {
	}

	/** Median of what similar events charge, rounded to a friendly R10/R5 price. */
	public static PriceSuggestion price(List<BigDecimal> comparable, boolean student) {
		List<BigDecimal> xs = comparable.stream().filter(p -> p != null && p.signum() > 0).sorted().toList();
		if (xs.isEmpty()) {
			BigDecimal base = student ? new BigDecimal("50") : new BigDecimal("150");
			return new PriceSuggestion(base.multiply(new BigDecimal("0.7")).setScale(0, RoundingMode.HALF_UP), base, base.multiply(new BigDecimal("1.5")).setScale(0, RoundingMode.HALF_UP),
					0, "No similar events yet, so this is a typical starting price" + (student ? " for students" : ""));
		}
		BigDecimal med = quantile(xs, 0.5);
		if (student) {
			med = med.multiply(new BigDecimal("0.6"));
		}
		BigDecimal lo = friendly(student ? quantile(xs, 0.25).multiply(new BigDecimal("0.6")) : quantile(xs, 0.25));
		BigDecimal hi = friendly(student ? quantile(xs, 0.75).multiply(new BigDecimal("0.6")) : quantile(xs, 0.75));
		return new PriceSuggestion(lo, friendly(med), hi, xs.size(), "Based on " + xs.size() + " similar event" + (xs.size() == 1 ? "" : "s") + " nearby"
				+ (student ? ", with a student discount" : ""));
	}

	static BigDecimal quantile(List<BigDecimal> sorted, double q) {
		double pos = q * (sorted.size() - 1);
		int i = (int) Math.floor(pos);
		int j = Math.min(i + 1, sorted.size() - 1);
		BigDecimal f = BigDecimal.valueOf(pos - i);
		return sorted.get(i).add(sorted.get(j).subtract(sorted.get(i)).multiply(f));
	}

	static BigDecimal friendly(BigDecimal p) {
		if (p.compareTo(new BigDecimal("100")) < 0) {
			return p.divide(BigDecimal.valueOf(5), 0, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(5));
		}
		return p.divide(BigDecimal.TEN, 0, RoundingMode.HALF_UP).multiply(BigDecimal.TEN);
	}

	public record Forecast(int sold, int capacity, double perDay, int projected, Integer sellOutInDays, String outlook) {
	}

	/** Straight-line forecast from sales so far, with a last-week boost (most SA tickets sell late). */
	public static Forecast forecast(int sold, int capacity, LocalDate onSaleSince, LocalDate today, LocalDate eventDay, int soldLast7Days) {
		long daysOn = Math.max(1, ChronoUnit.DAYS.between(onSaleSince, today));
		long left = Math.max(0, ChronoUnit.DAYS.between(today, eventDay));
		double recent = soldLast7Days / 7.0;
		double rate = Math.max(sold / (double) daysOn, recent);
		double lastWeekBoost = Math.min(left, 7) * rate * 0.5;
		int projected = (int) Math.round(sold + rate * left + lastWeekBoost);
		if (capacity > 0) {
			projected = Math.min(projected, capacity);
		}
		Integer sellOut = null;
		if (capacity > 0 && rate > 0 && sold < capacity) {
			int d = (int) Math.ceil((capacity - sold) / rate);
			sellOut = d <= left ? d : null;
		}
		String outlook;
		if (capacity > 0 && sold >= capacity) {
			outlook = "Sold out";
		} else if (sellOut != null) {
			outlook = "On track to sell out in about " + sellOut + " day" + (sellOut == 1 ? "" : "s");
		} else if (capacity > 0 && projected >= capacity * 0.7) {
			outlook = "Healthy: about " + Math.round(100.0 * projected / capacity) + "% full by the day";
		} else {
			outlook = "Slow: about " + (capacity > 0 ? Math.round(100.0 * projected / capacity) + "% full" : projected + " tickets") + " at this pace";
		}
		return new Forecast(sold, capacity, Math.round(rate * 10) / 10.0, projected, sellOut, outlook);
	}

	public static List<String> promoTips(Forecast f, long daysLeft, boolean hasEarlyBird, boolean hasBanner, int referralSales, boolean student) {
		List<String> tips = new ArrayList<>();
		if (!hasBanner) {
			tips.add("Add a poster. Events with a picture get far more taps on WhatsApp and Instagram.");
		}
		boolean slow = f.outlook().startsWith("Slow");
		if (slow && daysLeft > 14 && !hasEarlyBird) {
			tips.add("Open a 48-hour Early Bird tier to get the first sales moving.");
		}
		if (slow && daysLeft <= 14) {
			tips.add("Send a group deal: 4 tickets for the price of 3, so friends can split the cost on Azantix.");
		}
		if (referralSales == 0) {
			tips.add("Share your affiliate link with 3 promoters or society leads; they earn per sale and you only pay when it works.");
		}
		if (student) {
			tips.add("Post in campus society WhatsApp groups and list the event on the campus hub.");
		}
		if (daysLeft <= 3 && f.capacity() > f.sold()) {
			tips.add("Last push: post a countdown story and remind people the QR works with no data.");
		}
		if (f.sellOutInDays() != null) {
			tips.add("You're selling fast. Consider a final price tier or opening the resale waitlist.");
		}
		if (tips.isEmpty()) {
			tips.add("Keep posting: a short video from rehearsal or the venue keeps interest up.");
		}
		return tips.size() > 4 ? tips.subList(0, 4) : tips;
	}

	/** An LLM reply is only used if it's a sensible length and doesn't invent payment methods we don't offer. */
	public static boolean acceptable(String llm) {
		if (llm == null) {
			return false;
		}
		String t = llm.trim();
		String l = t.toLowerCase(Locale.ROOT);
		return t.length() >= 40 && t.length() <= 2000 && !l.contains("bitcoin") && !l.contains("as an ai");
	}

	private static boolean blank(String s) {
		return s == null || s.isBlank();
	}

	private static String nz(String s, String d) {
		return blank(s) ? d : s.trim();
	}

	private static String lower(String s) {
		return s == null ? "" : s.toLowerCase(Locale.ROOT).trim();
	}
}
