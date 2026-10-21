package za.vula.api.ops;

public final class DegradeRules {
	private DegradeRules() {}

	public static boolean readOnly(int slowReadingsInARow) {
		return slowReadingsInARow >= 2;
	}
}
