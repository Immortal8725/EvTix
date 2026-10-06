package za.vula.api.common;

/** Member lists show a masked number. The leader can still see the full one. */
public final class PhoneMask {
	private PhoneMask() {}

	public static boolean openSeat(String phone) {
		return phone == null || phone.isBlank() || "unassigned".equalsIgnoreCase(phone);
	}

	public static String mask(String phone) {
		if (openSeat(phone)) {
			return "Open seat";
		}
		String digits;
		try {
			digits = Util.normalizePhone(phone);
		} catch (RuntimeException ex) {
			digits = phone.replaceAll("\\D", "");
		}
		if (digits.length() < 7) {
			return "•••";
		}
		return digits.substring(0, 3) + "•••" + digits.substring(digits.length() - 4);
	}

	public static String show(String phone, boolean leader) {
		if (leader && !openSeat(phone)) {
			return phone;
		}
		return mask(phone);
	}
}
