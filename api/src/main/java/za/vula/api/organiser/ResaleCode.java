package za.vula.api.organiser;

/** Resale retires the seller's code. The gate only accepts the buyer's new one. */
public final class ResaleCode {
	public static final String REPLACED_MESSAGE = "This code was replaced after resale";

	public static final String INVALID_MESSAGE = "Invalid code: signature check failed";

	private ResaleCode() {}

	public record Pass(String retiredSeed, String liveSeed) {}

	public record Decision(boolean allowed, String message) {}

	public static Pass reissue(String oldSeed, String newSeed) {
		if (oldSeed == null || oldSeed.isBlank() || newSeed == null || newSeed.isBlank() || oldSeed.equals(newSeed)) {
			throw new IllegalArgumentException("Resale must issue a new code");
		}
		return new Pass(oldSeed, newSeed);
	}

	public static Decision gate(String status, String payloadSeed, String currentSeed, boolean revoked) {
		if ("transferred".equals(status) || revoked) {
			return new Decision(false, REPLACED_MESSAGE);
		}
		if (payloadSeed != null && currentSeed != null && !payloadSeed.equals(currentSeed)) {
			return new Decision(false, INVALID_MESSAGE);
		}
		return new Decision(true, null);
	}
}
