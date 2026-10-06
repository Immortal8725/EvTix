package za.vula.api.common;

import java.util.List;
import java.util.UUID;

/** Split and stokvel detail is for the leader and members only. */
public final class SplitAccess {
	private SplitAccess() {}

	public static boolean samePhone(String left, String right) {
		if (PhoneMask.openSeat(left) || PhoneMask.openSeat(right)) {
			return false;
		}
		try {
			return Util.normalizePhone(left).equals(Util.normalizePhone(right));
		} catch (RuntimeException ex) {
			return false;
		}
	}

	public static boolean canRead(UUID viewerId, UUID leaderId, List<UUID> memberUserIds, List<String> phones,
			String viewerPhone) {
		if (viewerId == null) {
			return false;
		}
		if (viewerId.equals(leaderId)) {
			return true;
		}
		if (memberUserIds != null) {
			for (UUID id : memberUserIds) {
				if (viewerId.equals(id)) {
					return true;
				}
			}
		}
		if (phones != null) {
			for (String phone : phones) {
				if (samePhone(phone, viewerPhone)) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * The matching invitee or the leader pays a named seat.
	 * An open seat can be taken by the person the leader sent the link to.
	 */
	public static boolean canPay(UUID viewerId, UUID leaderId, UUID memberUserId, String invitedPhone, String viewerPhone) {
		if (viewerId == null) {
			return false;
		}
		if (viewerId.equals(leaderId)) {
			return true;
		}
		if (memberUserId != null && memberUserId.equals(viewerId)) {
			return true;
		}
		if (PhoneMask.openSeat(invitedPhone)) {
			return true;
		}
		return samePhone(invitedPhone, viewerPhone);
	}
}
