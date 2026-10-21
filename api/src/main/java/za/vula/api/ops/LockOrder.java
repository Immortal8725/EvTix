package za.vula.api.ops;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/** Carts lock ticket types in one fixed order (by id) so two buyers can never deadlock each other. */
public final class LockOrder {
	private LockOrder() {}

	public static List<Map<String, Object>> sortByType(List<Map<String, Object>> cart) {
		List<Map<String, Object>> out = new ArrayList<>(cart);
		out.sort(Comparator.comparing(l -> String.valueOf(l.get("ticketTypeId"))));
		return out;
	}
}
