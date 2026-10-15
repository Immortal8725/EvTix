package za.vula.api.payouts;

import java.util.Locale;
import java.util.Map;
import za.vula.api.common.ApiException;

/**
 * Format checks for South African bank accounts. This is not proof of ownership: a super admin still
 * verifies the account (bank confirmation letter) before any payout to it can be batched.
 */
public final class BankRules {
	private BankRules() {
	}

	/** Universal branch codes of the main South African banks. */
	public static final Map<String, String> UNIVERSAL_BRANCH = Map.ofEntries(
			Map.entry("absa", "632005"), Map.entry("african bank", "430000"), Map.entry("bidvest bank", "462005"),
			Map.entry("capitec", "470010"), Map.entry("capitec business", "450105"), Map.entry("discovery bank", "679000"),
			Map.entry("fnb", "250655"), Map.entry("investec", "580105"), Map.entry("nedbank", "198765"),
			Map.entry("old mutual", "462005"), Map.entry("standard bank", "051001"), Map.entry("tymebank", "678910"));

	public static final java.util.Set<String> ACCOUNT_TYPES = java.util.Set.of("cheque", "savings", "transmission");

	public record Checked(String bank, String branchCode, String accountNumber, String accountType, String holder) {
		public String last4() {
			return accountNumber.substring(accountNumber.length() - 4);
		}
	}

	public static String digits(String s) {
		return s == null ? "" : s.replaceAll("[\\s-]", "");
	}

	public static Checked check(String bank, String branchCode, String accountNumber, String accountType, String holder) {
		String b = bank == null ? "" : bank.trim().toLowerCase(Locale.ROOT);
		if (!UNIVERSAL_BRANCH.containsKey(b)) {
			throw ApiException.bad("Choose your bank from the list");
		}
		String acc = digits(accountNumber);
		if (!acc.matches("\\d{7,16}")) {
			throw ApiException.bad("Account numbers are 7 to 16 digits");
		}
		if (acc.chars().distinct().count() == 1) {
			throw ApiException.bad("That account number doesn't look real");
		}
		String br = digits(branchCode);
		if (br.isEmpty()) {
			br = UNIVERSAL_BRANCH.get(b);
		}
		if (!br.matches("\\d{6}")) {
			throw ApiException.bad("Branch codes are 6 digits");
		}
		String type = accountType == null || accountType.isBlank() ? "cheque" : accountType.trim().toLowerCase(Locale.ROOT);
		if (!ACCOUNT_TYPES.contains(type)) {
			throw ApiException.bad("Account type must be cheque, savings or transmission");
		}
		String h = holder == null ? "" : holder.trim().replaceAll("\\s+", " ");
		if (h.length() < 2 || h.length() > 120) {
			throw ApiException.bad("Enter the account holder's name as the bank has it");
		}
		return new Checked(b, br, acc, type, h);
	}

	/** Shown to organisers and admins: never more than the last four digits. */
	public static String mask(String last4) {
		return last4 == null || last4.isBlank() ? null : "•••• " + last4;
	}
}
