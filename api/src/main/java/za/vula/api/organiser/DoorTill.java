package za.vula.api.organiser;

import za.vula.api.common.ApiException;
import za.vula.api.security.AccessPolicy;

/**
 * Door cash is written by gate staff and stays off the online paid path.
 * Card sales use the same rails and stay unpaid until a provider webhook.
 */
public final class DoorTill {
	public static final String CASH_STATUS = "door_cash";

	private DoorTill() {}

	public static boolean allowed(String role) {
		return AccessPolicy.isGateStaff(role);
	}

	public static void require(String role) {
		if (!allowed(role)) {
			throw ApiException.forbidden("Only gate staff can use the door till");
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
