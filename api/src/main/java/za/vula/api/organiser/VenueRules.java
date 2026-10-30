package za.vula.api.organiser;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import za.vula.api.common.ApiException;

/** Checks a saved venue's name and seat plan before it is stored. Pure, so it is unit-tested without a database. */
public final class VenueRules {
	private static final ObjectMapper JSON = new ObjectMapper();
	public static final int MAX_SEATS = 2000;

	private VenueRules() {}

	public static String text(Object raw, int max, String what, boolean required) {
		String s = raw == null ? "" : raw.toString().trim();
		if (required && s.isEmpty()) {
			throw ApiException.bad(what + " is required");
		}
		if (s.length() > max) {
			throw ApiException.bad(what + " can be up to " + max + " characters");
		}
		return s.isEmpty() ? null : s;
	}

	public record Plan(String json, int seats) {}

	/** Normalises {sections, stage} the same way the event planner does and counts the seats. */
	@SuppressWarnings("unchecked")
	public static Plan plan(Object raw) {
		if (!(raw instanceof Map<?, ?> m) || !(m.get("sections") instanceof List<?> list) || list.isEmpty()) {
			throw ApiException.bad("A venue needs at least one section");
		}
		if (list.size() > 30) {
			throw ApiException.bad("A venue can have up to 30 sections");
		}
		List<Map<String, Object>> sections = new ArrayList<>();
		int total = 0;
		for (Object item : list) {
			if (!(item instanceof Map<?, ?> sm)) {
				throw ApiException.bad("Each section needs a name and rows");
			}
			Map<String, Object> spec = (Map<String, Object>) sm;
			String name = text(spec.get("name"), 60, "Section name", true);
			Object layoutRaw = spec.get("layout");
			String kind = SeatPlan.kind(layoutRaw instanceof Map<?, ?> lm ? lm.get("kind") : null);
			if (!(spec.get("rows") instanceof List<?> rows) || rows.isEmpty()) {
				throw ApiException.bad(name + " needs at least one row");
			}
			List<Map<String, Object>> cleanRows = new ArrayList<>();
			for (Object r : rows) {
				Map<String, Object> row = (Map<String, Object>) r;
				String label = text(row.get("label"), 6, "Row label", true).toUpperCase(java.util.Locale.ROOT);
				int seats = SeatPlan.clamp(row.get("seats"), 0, 999, 0);
				if (seats < 1 || seats > 80 || (SeatPlan.TABLES.equals(kind) && seats > 16)) {
					throw ApiException.bad(SeatPlan.TABLES.equals(kind) ? "A round table seats 1 to 16" : "Rows need 1–80 seats");
				}
				total += seats;
				cleanRows.add(Map.of("label", label, "seats", seats));
			}
			if (total > MAX_SEATS) {
				throw ApiException.bad("A venue can hold up to " + MAX_SEATS + " seats");
			}
			Map<String, Object> out = new LinkedHashMap<>();
			out.put("name", name);
			Object price = spec.get("price");
			out.put("price", price == null ? 0 : price);
			out.put("colour", spec.get("colour") == null ? "#b98cf0" : spec.get("colour").toString());
			out.put("layout", SeatPlan.read(SeatPlan.layout(layoutRaw)));
			out.put("rows", cleanRows);
			sections.add(out);
		}
		Map<String, Object> plan = new LinkedHashMap<>();
		plan.put("sections", sections);
		String stage = SeatPlan.stage(m.get("stage"));
		plan.put("stage", stage == null ? null : SeatPlan.read(stage));
		try {
			return new Plan(JSON.writeValueAsString(plan), total);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}
}
