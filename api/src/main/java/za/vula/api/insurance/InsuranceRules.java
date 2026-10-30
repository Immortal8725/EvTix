package za.vula.api.insurance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Set;

public final class InsuranceRules {
	public static final Set<String> REASONS = Set.of("illness", "injury", "family_emergency", "transport", "weather", "other");
	/** Covered reasons the stub auto-approves; "other" always goes to manual review. */
	static final Set<String> AUTO = Set.of("illness", "injury", "family_emergency", "transport");

	private InsuranceRules() {}

	/** 7% of the order, at least R10, rounded up to R1. */
	public static BigDecimal premium(BigDecimal total) {
		BigDecimal p = total.multiply(new BigDecimal("0.07")).setScale(0, RoundingMode.CEILING);
		return p.max(new BigDecimal("10")).setScale(2, RoundingMode.UNNECESSARY);
	}

	public static String claimProblem(String reason, String status, boolean eventStarted, boolean ticketScanned) {
		if (reason == null || !REASONS.contains(reason)) return "Pick a reason for the claim";
		if (!"active".equals(status)) return "This order has no active cover";
		if (ticketScanned) return "A ticket that was scanned in can't be claimed";
		if (eventStarted && !"illness".equals(reason) && !"injury".equals(reason) && !"family_emergency".equals(reason))
			return "After the event starts, only illness, injury or family emergency claims are accepted";
		return null;
	}
}
