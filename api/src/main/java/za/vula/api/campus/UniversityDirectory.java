package za.vula.api.campus;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import za.vula.api.common.ApiException;

/** Known university mail domains. A typed address is not accepted until it matches one of these. */
public final class UniversityDirectory {
	private static final Map<String, String> DOMAINS = new LinkedHashMap<>();

	static {
		DOMAINS.put("wits.ac.za", "Wits");
		DOMAINS.put("uct.ac.za", "UCT");
		DOMAINS.put("myuct.ac.za", "UCT");
		DOMAINS.put("uj.ac.za", "UJ");
		DOMAINS.put("ukzn.ac.za", "UKZN");
		DOMAINS.put("sun.ac.za", "Stellenbosch");
		DOMAINS.put("up.ac.za", "UP");
		DOMAINS.put("tuks.co.za", "UP");
		DOMAINS.put("uwc.ac.za", "UWC");
		DOMAINS.put("ru.ac.za", "Rhodes");
		DOMAINS.put("ufs.ac.za", "UFS");
		DOMAINS.put("uf.ac.za", "UFS");
		DOMAINS.put("nwu.ac.za", "NWU");
		DOMAINS.put("unisa.ac.za", "UNISA");
		DOMAINS.put("cput.ac.za", "CPUT");
		DOMAINS.put("dut.ac.za", "DUT");
		DOMAINS.put("tut.ac.za", "TUT");
		DOMAINS.put("mandela.ac.za", "NMU");
		DOMAINS.put("ul.ac.za", "UL");
	}

	private UniversityDirectory() {}

	public static Optional<String> campusOf(String email) {
		String domain = domain(email);
		if (domain == null) {
			return Optional.empty();
		}
		for (Map.Entry<String, String> entry : DOMAINS.entrySet()) {
			if (domain.equals(entry.getKey()) || domain.endsWith("." + entry.getKey())) {
				return Optional.of(entry.getValue());
			}
		}
		return Optional.empty();
	}

	public static String requireCampus(String email) {
		return campusOf(email).orElseThrow(() -> ApiException.bad("Use an email at a real university domain"));
	}

	public static boolean knownName(String name) {
		if (name == null || name.isBlank()) {
			return false;
		}
		String wanted = name.trim();
		return DOMAINS.values().stream().anyMatch(n -> n.equalsIgnoreCase(wanted));
	}

	public static List<String> names() {
		return DOMAINS.values().stream().distinct().sorted().toList();
	}

	static String domain(String email) {
		if (email == null) {
			return null;
		}
		String value = email.trim().toLowerCase(Locale.ROOT);
		int at = value.lastIndexOf('@');
		if (at < 1 || at >= value.length() - 1) {
			return null;
		}
		String domain = value.substring(at + 1);
		if (domain.contains(" ") || !domain.contains(".")) {
			return null;
		}
		return domain;
	}
}
