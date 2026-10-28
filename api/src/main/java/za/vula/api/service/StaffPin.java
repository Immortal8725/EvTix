package za.vula.api.service;

/** Gate scanner PINs: 4 to 8 digits, typed on the Azantix Gate app's number pad. */
public final class StaffPin {
	private StaffPin() {
	}

	public static boolean valid(String pin) {
		return pin != null && pin.matches("\\d{4,8}");
	}
}
