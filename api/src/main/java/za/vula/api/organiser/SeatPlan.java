package za.vula.api.organiser;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import za.vula.api.common.ApiException;

/** Drag-and-drop planner layout: where a section or the stage sits on the 0–100 grid, and where the aisles fall. */
public final class SeatPlan {
	private static final ObjectMapper JSON = new ObjectMapper();

	private SeatPlan() {}

	static int clamp(Object v, int lo, int hi, int dflt) {
		if (v == null) {
			return dflt;
		}
		try {
			int n = (int) Math.round(Double.parseDouble(v.toString()));
			return Math.max(lo, Math.min(hi, n));
		} catch (NumberFormatException e) {
			throw ApiException.bad("Planner positions must be numbers");
		}
	}

	/** Section layout to store: {x, y, aisles}. Aisles are seat numbers an aisle follows (1–79). */
	public static String layout(Object raw) {
		Map<String, Object> in = raw instanceof Map<?, ?> m ? cast(m) : Map.of();
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("x", clamp(in.get("x"), 0, 100, 10));
		out.put("y", clamp(in.get("y"), 0, 100, 30));
		TreeSet<Integer> aisles = new TreeSet<>();
		if (in.get("aisles") instanceof List<?> list) {
			if (list.size() > 20) {
				throw ApiException.bad("A section can have up to 20 aisles");
			}
			for (Object a : list) {
				aisles.add(clamp(a, 1, 79, 1));
			}
		}
		out.put("aisles", new ArrayList<>(aisles));
		return write(out);
	}

	/** Stage marker to store, or null when the planner has no stage. */
	public static String stage(Object raw) {
		if (!(raw instanceof Map<?, ?> m)) {
			return null;
		}
		Map<String, Object> in = cast(m);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("x", clamp(in.get("x"), 0, 100, 30));
		out.put("y", clamp(in.get("y"), 0, 100, 2));
		out.put("w", clamp(in.get("w"), 10, 100, 40));
		String label = in.get("label") == null ? "Stage" : in.get("label").toString().trim();
		out.put("label", label.isBlank() ? "Stage" : label.substring(0, Math.min(40, label.length())));
		return write(out);
	}

	public static Map<String, Object> read(String json) {
		if (json == null || json.isBlank()) {
			return Map.of();
		}
		try {
			return JSON.readValue(json, new TypeReference<Map<String, Object>>() {});
		} catch (Exception e) {
			return Map.of();
		}
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> cast(Map<?, ?> m) {
		return (Map<String, Object>) m;
	}

	private static String write(Map<String, Object> m) {
		try {
			return JSON.writeValueAsString(m);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}
}
