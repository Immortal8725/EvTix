package za.vula.api.affiliates;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Pure affiliate rules. No database; unit-tested. */
public final class AffiliateRules {
	public static final BigDecimal MIN_PAYOUT = new BigDecimal("100.00");
	public static final BigDecimal MAX_SHARE = new BigDecimal("50");
	public static final BigDecimal DEFAULT_SHARE = new BigDecimal("30");

	/** Universal branch codes, same list as organiser payouts. */
	public static final Map<String, String> UNIVERSAL_BRANCH = Map.ofEntries(
			Map.entry("absa", "632005"), Map.entry("african bank", "430000"), Map.entry("bidvest bank", "462005"),
			Map.entry("capitec", "470010"), Map.entry("capitec business", "450105"), Map.entry("discovery bank", "679000"),
			Map.entry("fnb", "250655"), Map.entry("investec", "580105"), Map.entry("nedbank", "198765"),
			Map.entry("old mutual", "462005"), Map.entry("standard bank", "051001"), Map.entry("tymebank", "678910"));
	public static final Set<String> ACCOUNT_TYPES = Set.of("cheque", "savings", "transmission");

	private AffiliateRules() {}

	/** Commission is a share of the Azantix booking fee on the order, so the organiser's money is never touched. */
	public static BigDecimal commission(BigDecimal platformFee, BigDecimal sharePct) {
		if (platformFee == null || platformFee.signum() <= 0 || sharePct == null || sharePct.signum() <= 0) {
			return BigDecimal.ZERO.setScale(2);
		}
		return platformFee.multiply(sharePct).divide(new BigDecimal("100"), 2, RoundingMode.DOWN);
	}

	public static BigDecimal share(Object raw) {
		BigDecimal v;
		try {
			v = new BigDecimal(String.valueOf(raw).trim().replace(",", "."));
		} catch (Exception e) {
			throw ApiException.bad("Share must be a number from 0 to 50");
		}
		if (v.signum() < 0 || v.compareTo(MAX_SHARE) > 0) throw ApiException.bad("Share must be from 0% to 50% of the booking fee");
		return v.setScale(2, RoundingMode.HALF_UP);
	}

	public static String status(Object raw) {
		String s = raw == null ? "" : raw.toString().trim().toLowerCase(Locale.ROOT);
		if (!s.equals("active") && !s.equals("paused")) throw ApiException.bad("Status must be active or paused");
		return s;
	}

	/** Who may earn on an order: an active affiliate who is not the buyer, on an online order with a booking fee. */
	public static boolean earns(boolean affiliateActive, boolean selfPurchase, String channel, BigDecimal platformFee) {
		return affiliateActive && !selfPurchase && !"door".equals(channel) && platformFee != null && platformFee.signum() > 0;
	}

	public static void canRequest(BigDecimal available, String bankStatus) {
		if (!"verified".equals(bankStatus)) throw ApiException.bad("Add your bank account and wait for it to be checked first");
		if (available == null || available.compareTo(MIN_PAYOUT) < 0) {
			throw ApiException.bad("You can ask for a payout once R100 is available");
		}
	}

	/** Allowed super admin moves on an affiliate payout. */
	public static String next(String current, String action) {
		return switch (action) {
			case "approve" -> "requested".equals(current) ? "approved" : bad(current, action);
			case "hold" -> "requested".equals(current) || "approved".equals(current) ? "held" : bad(current, action);
			case "release" -> "held".equals(current) ? "approved" : bad(current, action);
			case "paid" -> "approved".equals(current) ? "paid" : bad(current, action);
			case "reject" -> "requested".equals(current) || "held".equals(current) || "approved".equals(current) ? "rejected"
					: bad(current, action);
			default -> throw ApiException.bad("Unknown action");
		};
	}

	private static String bad(String current, String action) {
		String verb = Map.of("approve", "approve", "hold", "hold", "release", "release", "paid", "mark as paid", "reject", "reject")
				.getOrDefault(action, action);
		throw ApiException.conflict("Cannot " + verb + " a payout that is " + current);
	}

	public static String reason(String raw, String what) {
		String r = raw == null ? "" : raw.trim();
		if (r.length() < 5 || r.length() > 300) throw ApiException.bad("Give a " + what + " of 5 to 300 characters");
		return r;
	}

	public static String bankReference(String raw) {
		String r = raw == null ? "" : raw.trim();
		if (!r.matches("[A-Za-z0-9 /_-]{4,80}")) throw ApiException.bad("Enter the bank's payment reference (4 to 80 characters)");
		return r;
	}

	public record Bank(String bank, String branchCode, String accountNumber, String accountType, String holder) {
		public String last4() {
			return accountNumber.substring(accountNumber.length() - 4);
		}
	}

	public static Bank bank(String bank, String branchCode, String accountNumber, String accountType, String holder) {
		String b = bank == null ? "" : bank.trim().toLowerCase(Locale.ROOT);
		if (!UNIVERSAL_BRANCH.containsKey(b)) throw ApiException.bad("Choose your bank from the list");
		String acc = accountNumber == null ? "" : accountNumber.replaceAll("[\\s-]", "");
		if (!acc.matches("\\d{7,16}")) throw ApiException.bad("Account numbers are 7 to 16 digits");
		if (acc.chars().distinct().count() == 1) throw ApiException.bad("That account number doesn't look real");
		String br = branchCode == null ? "" : branchCode.replaceAll("[\\s-]", "");
		if (br.isEmpty()) br = UNIVERSAL_BRANCH.get(b);
		if (!br.matches("\\d{6}")) throw ApiException.bad("Branch codes are 6 digits");
		String type = accountType == null || accountType.isBlank() ? "cheque" : accountType.trim().toLowerCase(Locale.ROOT);
		if (!ACCOUNT_TYPES.contains(type)) throw ApiException.bad("Account type must be cheque, savings or transmission");
		String h = holder == null ? "" : holder.trim().replaceAll("\\s+", " ");
		if (h.length() < 2 || h.length() > 120) throw ApiException.bad("Enter the account holder's name as the bank has it");
		return new Bank(b, br, acc, type, h);
	}
}
