package za.vula.api.organiser;

import za.vula.api.common.ApiException;
import java.util.Locale;

/**
 * Only supervisors run the door till; scanners and staff keep scanning.
 * Door cash is written by a supervisor and stays off the online paid path.
 * Card sales use the same rails and stay unpaid until a provider webhook.
 */
public final class DoorTill {
	public static final String CASH_STATUS = "door_cash";

	private DoorTill() {}

	public static boolean allowed(String role) {
		return role != null && "supervisor".equals(role.trim().toLowerCase(Locale.ROOT));
	}

	public static void require(String role) {
		if (!allowed(role)) {
			throw ApiException.forbidden("The door till is for supervisors only");
		}
	}

	public static void refuseExistingOrder(boolean targetsExistingOrder) {
		if (targetsExistingOrder) {
			throw ApiException.forbidden("Door till cannot mark an online order paid");
		}
	}

	public static boolean marksOnlineOrderPaid(String tender) {
		return false;
	}

	public static String cashStatus() {
		return CASH_STATUS;
	}

	public static boolean cashIsSeparate(String status) {
		return CASH_STATUS.equals(status);
	}
}
