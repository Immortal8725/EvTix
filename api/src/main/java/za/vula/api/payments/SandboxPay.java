package za.vula.api.payments;

import za.vula.api.common.ApiException;

/**
 * There is no sandbox button that marks an order paid.
 * A bank or PSP webhook is the only settlement path.
 */
public final class SandboxPay {
	private SandboxPay() {}

	public static ApiException refused() {
		return ApiException.forbidden(
				"Payment is not live. An order is marked paid only by a bank or card provider webhook.");
	}
}
