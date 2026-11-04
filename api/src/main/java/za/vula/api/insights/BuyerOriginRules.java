package za.vula.api.insights;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * "Where buyers come from", POPIA-safe. Works on counts of distinct buyers only: no names, phones or addresses
 * leave the server. A city is shown only when at least {@code min} buyers came from it; smaller cities fold into their
 * province, small provinces fold into "Other areas", and anything still under the minimum is not shown at all.
 */
public final class BuyerOriginRules {
	public static final int DEFAULT_MIN = 10;
	public static final int FLOOR = 5;
	public static final String OTHER = "Other areas";

	private BuyerOriginRules() {}

	public record Row(String city, String province, long buyers) {}

	public record Bucket(String level, String name, String province, long buyers) {}

	/** VULA_ORIGIN_MIN_BUCKET, never below five. */
	public static int min(String env) {
		try {
			return Math.max(FLOOR, Integer.parseInt(env == null ? "" : env.trim()));
		} catch (NumberFormatException e) {
			return DEFAULT_MIN;
		}
	}

	static String clean(String s) {
		if (s == null || s.isBlank()) return null;
		String t = s.trim().replaceAll("\\s+", " ");
		return t.substring(0, 1).toUpperCase(Locale.ROOT) + t.substring(1).toLowerCase(Locale.ROOT);
	}

	public static List<Bucket> buckets(List<Row> rows, int min) {
		Map<String, Long> cities = new LinkedHashMap<>();
		Map<String, String> cityProvince = new LinkedHashMap<>();
		Map<String, Long> provinceRest = new LinkedHashMap<>();
		long other = 0;
		for (Row r : rows) {
			String c = clean(r.city()), p = clean(r.province());
			if (c != null) {
				String key = c + "|" + (p == null ? "" : p);
				cities.merge(key, r.buyers(), Long::sum);
				cityProvince.put(key, p);
			} else if (p != null) {
				provinceRest.merge(p, r.buyers(), Long::sum);
			} else {
				other += r.buyers();
			}
		}
		List<Bucket> out = new ArrayList<>();
		for (Map.Entry<String, Long> e : cities.entrySet()) {
			String p = cityProvince.get(e.getKey());
			if (e.getValue() >= min) {
				out.add(new Bucket("city", e.getKey().split("\\|", -1)[0], p, e.getValue()));
			} else if (p != null) {
				provinceRest.merge(p, e.getValue(), Long::sum);
			} else {
				other += e.getValue();
			}
		}
		for (Map.Entry<String, Long> e : provinceRest.entrySet()) {
			if (e.getValue() >= min) {
				out.add(new Bucket("province", e.getKey(), e.getKey(), e.getValue()));
			} else {
				other += e.getValue();
			}
		}
		if (other >= min) out.add(new Bucket("other", OTHER, null, other));
		out.sort((a, b) -> Long.compare(b.buyers(), a.buyers()));
		return out;
	}

	/** Buyers left out because their bucket stayed under the minimum. */
	public static long hidden(List<Row> rows, List<Bucket> shown) {
		return rows.stream().mapToLong(Row::buyers).sum() - shown.stream().mapToLong(Bucket::buyers).sum();
	}
}
