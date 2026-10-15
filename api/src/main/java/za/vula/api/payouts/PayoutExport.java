package za.vula.api.payouts;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/** Bank-import CSV for one batch. Generic layout most South African business banking portals accept. */
public final class PayoutExport {
	private PayoutExport() {
	}

	public static final String HEADER = "Recipient name,Bank,Branch code,Account number,Account type,Amount,Their reference,Our reference";

	public static String csv(String batchRef, List<PayoutProvider.PayoutLine> lines) {
		StringBuilder sb = new StringBuilder(HEADER).append("\r\n");
		for (PayoutProvider.PayoutLine l : lines) {
			sb.append(cell(l.accountHolder())).append(',')
					.append(cell(l.bank())).append(',')
					.append(cell(l.branchCode())).append(',')
					.append(cell(l.accountNumber())).append(',')
					.append(cell(l.accountType())).append(',')
					.append(l.amount().setScale(2, RoundingMode.HALF_UP).toPlainString()).append(',')
					.append(cell(l.reference())).append(',')
					.append(cell(batchRef)).append("\r\n");
		}
		return sb.toString();
	}

	public static BigDecimal total(List<PayoutProvider.PayoutLine> lines) {
		return lines.stream().map(PayoutProvider.PayoutLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
	}

	/** Quotes, and defuses spreadsheet formulas (=, +, -, @) so a name can't run code when opened in Excel. */
	static String cell(String v) {
		String s = v == null ? "" : v;
		if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
			s = "'" + s;
		}
		return "\"" + s.replace("\"", "\"\"") + "\"";
	}

	/** Statement reference the organiser sees: max 20 chars, letters and digits only. */
	public static String reference(String batchRef) {
		return ("AZANTIX " + batchRef).replaceAll("[^A-Za-z0-9 ]", "").substring(0, Math.min(20, ("AZANTIX " + batchRef).length()));
	}
}
