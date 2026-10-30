package za.vula.api.organiser;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Best-available seat picking, hall shapes and organiser seat tools. Pure, so it can be tested without a database. */
public final class SeatExtras {
	private SeatExtras() {
	}

	public record Spot(String id, int number, boolean free, boolean wheelchair) {}

	public record Row(String section, int sectionOrder, int rowIndex, List<Spot> seats) {}

	public static final Set<String> SHAPES = Set.of("rows", "curved");
	public static final Set<String> ACTIONS = Set.of("hold", "block", "release", "wheelchair", "companion", "untag", "price", "unprice");
	public static final int MAX_BATCH = 2000;

	/**
	 * Best seats together: n side-by-side free seats in one row, front rows first, then closest to the middle of the row,
	 * avoiding a lone empty seat on either side. Wheelchair seats are only offered when asked for. Empty when none fit.
	 */
	public static List<String> best(List<Row> rows, int n, String onlySection, boolean wheelchair) {
		if (n < 1) {
			return List.of();
		}
		List<String> bestIds = List.of();
		double bestScore = Double.MAX_VALUE;
		for (Row r : rows) {
			if (onlySection != null && !onlySection.isBlank() && !onlySection.equals(r.section())) {
				continue;
			}
			List<Spot> s = r.seats();
			for (int i = 0; i + n <= s.size(); i++) {
				boolean ok = true;
				boolean hasWheel = false;
				for (int k = i; k < i + n; k++) {
					Spot p = s.get(k);
					if (!p.free() || (k > i && p.number() != s.get(k - 1).number() + 1)) {
						ok = false;
						break;
					}
					hasWheel |= p.wheelchair();
				}
				if (!ok || (wheelchair && !hasWheel) || (!wheelchair && hasWheel)) {
					continue;
				}
				double mid = (s.get(0).number() + s.get(s.size() - 1).number()) / 2.0;
				double centre = (s.get(i).number() + s.get(i + n - 1).number()) / 2.0;
				double score = r.sectionOrder() * 1000 + r.rowIndex() * 10 + Math.abs(centre - mid)
						+ (loneGap(s, i - 1, -1) ? 5 : 0) + (loneGap(s, i + n, 1) ? 5 : 0);
				if (score < bestScore) {
					bestScore = score;
					List<String> ids = new ArrayList<>();
					for (int k = i; k < i + n; k++) {
						ids.add(s.get(k).id());
					}
					bestIds = ids;
				}
			}
		}
		return bestIds;
	}

	/** True when the seat at idx is free but the next one out is not, so we would strand a single seat. */
	static boolean loneGap(List<Spot> s, int idx, int dir) {
		if (idx < 0 || idx >= s.size() || !s.get(idx).free()) {
			return false;
		}
		int next = idx + dir;
		return next < 0 || next >= s.size() || !s.get(next).free();
	}

	/** Hall shape for a rows section: straight or curved (0–100 bend), turned -45 to 45 degrees, optionally mirrored. */
	public static Map<String, Object> shape(Object shape, Object curve, Object angle, Object mirror) {
		String sh = shape == null ? "rows" : shape.toString().trim().toLowerCase(java.util.Locale.ROOT);
		if (sh.isEmpty()) {
			sh = "rows";
		}
		if (!SHAPES.contains(sh)) {
			throw new IllegalArgumentException("A section shape is rows or curved");
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("shape", sh);
		out.put("curve", "curved".equals(sh) ? SeatPlan.clamp(curve, 0, 100, 40) : 0);
		out.put("angle", SeatPlan.clamp(angle, -45, 45, 0));
		out.put("mirror", Boolean.TRUE.equals(mirror) || "true".equals(String.valueOf(mirror)));
		return out;
	}

	/** New status/tag/price for one seat after an organiser action. Sold or buyer-held seats are never changed. */
	public record Change(String status, String tag, BigDecimal price, String note) {}

	public static Change apply(String action, String status, String tag, BigDecimal price, BigDecimal newPrice, String note) {
		if (!ACTIONS.contains(action)) {
			throw new IllegalArgumentException("Unknown seat action");
		}
		boolean locked = "sold".equals(status) || "held".equals(status);
		switch (action) {
			case "hold", "block" -> {
				if (locked) {
					throw new IllegalStateException("Sold or held seats can't be changed");
				}
				String n = note == null ? null : note.trim();
				return new Change("hold".equals(action) ? "reserved" : "blocked", tag, price,
						n == null || n.isEmpty() ? null : n.substring(0, Math.min(80, n.length())));
			}
			case "release" -> {
				if (locked) {
					throw new IllegalStateException("Sold or held seats can't be changed");
				}
				return new Change("available", tag, price, null);
			}
			case "wheelchair", "companion" -> {
				return new Change(status, action, price, note);
			}
			case "untag" -> {
				return new Change(status, null, price, note);
			}
			case "price" -> {
				if (newPrice == null || newPrice.signum() < 0) {
					throw new IllegalArgumentException("Give a price of R0 or more");
				}
				if ("sold".equals(status)) {
					throw new IllegalStateException("Sold seats keep the price they were sold at");
				}
				return new Change(status, tag, newPrice.setScale(2, java.math.RoundingMode.HALF_UP), note);
			}
			default -> {
				return new Change(status, tag, null, note);
			}
		}
	}

	public static BigDecimal priceOf(BigDecimal override, BigDecimal sectionPrice) {
		return override != null ? override : sectionPrice;
	}

	/** What a buyer sees for a seat: reserved and blocked both read as unavailable, without saying why. */
	public static String publicStatus(String status) {
		return "reserved".equals(status) || "blocked".equals(status) ? "unavailable" : status;
	}
}
