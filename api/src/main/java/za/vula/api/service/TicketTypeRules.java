package za.vula.api.service;

import java.math.BigDecimal;
import java.util.Map;
import za.vula.api.common.ApiException;
import za.vula.api.domain.TicketType;

/** The one ticket-type standard shared by the app and the website: name, price (0 = free), quantity, description, max per order, students only, active. */
public final class TicketTypeRules {
	private TicketTypeRules() {}

	/** Applies a ticket-type payload to {@code tt}. An existing ticket sent with {@code active: false} is taken off sale (never deleted). */
	public static void apply(TicketType tt, Map<String, Object> t, boolean existing) {
		Object active = t.get("active");
		if (existing && active != null && !Boolean.parseBoolean(active.toString())) {
			tt.setActive(false);
			return;
		}
		String name = t.get("name") == null ? "" : t.get("name").toString().trim();
		if (name.isEmpty()) throw ApiException.bad("Every ticket type needs a name");
		BigDecimal price;
		int qty;
		int max;
		try {
			price = new BigDecimal(String.valueOf(t.get("price")));
			qty = Integer.parseInt(String.valueOf(t.get("quantity")));
			max = t.get("maxPerOrder") != null ? Integer.parseInt(t.get("maxPerOrder").toString()) : 10;
		} catch (NumberFormatException e) {
			throw ApiException.bad(name + ": price, quantity and max per order must be numbers");
		}
		if (price.signum() < 0) throw ApiException.bad(name + ": price can't be negative (use 0 for free)");
		if (qty < 1) throw ApiException.bad(name + ": quantity must be at least 1");
		if (qty < tt.getQuantitySold() + tt.getQuantityHeld()) {
			throw ApiException.bad(name + ": quantity can't be less than the " + (tt.getQuantitySold() + tt.getQuantityHeld()) + " already sold or held");
		}
		if (max < 1 || max > 50) throw ApiException.bad(name + ": max per order must be between 1 and 50");
		tt.setName(name);
		tt.setPrice(price);
		tt.setQuantityTotal(qty);
		tt.setQuantityAvailable(Math.max(0, qty - tt.getQuantitySold() - tt.getQuantityHeld()));
		tt.setDescription(t.get("description") != null ? t.get("description").toString() : "");
		tt.setMaxPerOrder(max);
		tt.setActive(true);
		if (t.get("studentOnly") != null) tt.setStudentOnly(Boolean.parseBoolean(t.get("studentOnly").toString()));
	}
}
