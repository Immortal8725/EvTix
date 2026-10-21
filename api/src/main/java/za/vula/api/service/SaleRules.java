package za.vula.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import za.vula.api.common.ApiException;
import za.vula.api.domain.TicketType;

/**
 * Time-limited sales on a ticket type. Pure rules, no database: the normal price is never
 * overwritten, the sale price is worked out from the sale fields at the moment of checkout.
 */
public final class SaleRules {
	private SaleRules() {}

	public static final int MAX_PERCENT = 90;
	public static final Duration MAX_LENGTH = Duration.ofDays(60);
	public static final Duration NOTICE_GAP = Duration.ofDays(7);

	private static BigDecimal money(BigDecimal v) {
		return v.setScale(2, RoundingMode.HALF_UP);
	}

	/** True while the sale window is open and the cap (if any) is not used up. */
	public static boolean active(TicketType t, OffsetDateTime now) {
		if (t == null || t.getSaleType() == null || t.getSaleValue() == null) return false;
		if (t.getSaleStartsAt() == null || t.getSaleEndsAt() == null) return false;
		if (now.isBefore(t.getSaleStartsAt()) || !now.isBefore(t.getSaleEndsAt())) return false;
		return t.getSaleCap() == null || t.getSaleUsed() < t.getSaleCap();
	}

	/** The sale price of one ticket (ignores the window). */
	public static BigDecimal salePrice(BigDecimal base, String type, BigDecimal value) {
		BigDecimal off = "percent".equals(type)
				? base.multiply(value).divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP)
				: value;
		BigDecimal p = base.subtract(off);
		return money(p.signum() < 0 ? BigDecimal.ZERO : p);
	}

	/** What one ticket costs right now. */
	public static BigDecimal price(TicketType t, OffsetDateTime now) {
		return active(t, now) ? salePrice(t.getPrice(), t.getSaleType(), t.getSaleValue()) : money(t.getPrice());
	}

	/** How many of {@code qty} tickets get the sale price (the rest pay the normal price once a cap runs out). */
	public static int saleQuantity(TicketType t, int qty, OffsetDateTime now) {
		if (!active(t, now)) return 0;
		if (t.getSaleCap() == null) return qty;
		return Math.max(0, Math.min(qty, t.getSaleCap() - t.getSaleUsed()));
	}

	public record Line(int saleQty, BigDecimal unit, BigDecimal fullUnit, BigDecimal total, BigDecimal savings) {}

	public static Line line(TicketType t, int qty, OffsetDateTime now) {
		BigDecimal full = money(t.getPrice());
		int onSale = saleQuantity(t, qty, now);
		BigDecimal sale = onSale > 0 ? salePrice(t.getPrice(), t.getSaleType(), t.getSaleValue()) : full;
		BigDecimal total = money(sale.multiply(BigDecimal.valueOf(onSale)).add(full.multiply(BigDecimal.valueOf(qty - onSale))));
		BigDecimal savings = money(full.multiply(BigDecimal.valueOf(qty)).subtract(total));
		BigDecimal unit = qty == 0 ? full : (onSale == qty ? sale : money(total.divide(BigDecimal.valueOf(qty), 4, RoundingMode.HALF_UP)));
		return new Line(onSale, unit, full, total, savings);
	}

	/** Checks a sale an organiser wants to set. Messages are shown to the organiser as-is. */
	public static void validate(BigDecimal base, String type, BigDecimal value, OffsetDateTime starts, OffsetDateTime ends,
			Integer cap, OffsetDateTime now) {
		if (!"percent".equals(type) && !"fixed".equals(type)) throw ApiException.bad("Choose % off or R off");
		if (value == null || value.signum() <= 0) throw ApiException.bad("The discount must be more than 0");
		if (base == null || base.signum() <= 0) throw ApiException.bad("Free tickets can't go on sale");
		if ("percent".equals(type) && value.compareTo(BigDecimal.valueOf(MAX_PERCENT)) > 0) {
			throw ApiException.bad("A sale can take at most " + MAX_PERCENT + "% off");
		}
		if ("fixed".equals(type) && value.compareTo(base) >= 0) {
			throw ApiException.bad("R off must be less than the ticket price (R" + money(base).toPlainString() + ")");
		}
		if (starts == null || ends == null) throw ApiException.bad("Choose when the sale starts and ends");
		if (!ends.isAfter(starts)) throw ApiException.bad("The sale must end after it starts");
		if (!ends.isAfter(now)) throw ApiException.bad("The sale end time has already passed");
		if (Duration.between(starts, ends).compareTo(MAX_LENGTH) > 0) throw ApiException.bad("A sale can run for at most 60 days");
		if (cap != null && cap < 1) throw ApiException.bad("The limit must be at least 1 ticket");
	}

	/** The bigger discount wins: promo (on the full price) or the sale savings. */
	public static boolean promoWins(BigDecimal saleSavings, BigDecimal promoOff) {
		return promoOff.compareTo(saleSavings == null ? BigDecimal.ZERO : saleSavings) > 0;
	}

	/** One sale message per event per week. */
	public static OffsetDateTime nextNoticeAt(OffsetDateTime lastNotified) {
		return lastNotified == null ? null : lastNotified.plus(NOTICE_GAP);
	}

	public static boolean canNotify(OffsetDateTime lastNotified, OffsetDateTime now) {
		return lastNotified == null || !now.isBefore(lastNotified.plus(NOTICE_GAP));
	}
}
