package za.vula.api.campus;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.campus.InsightRules.Point;

class InsightRulesTest {
	@Test
	void smallGroupsHidden() {
		assertThat(InsightRules.safe(4)).isNull();
		assertThat(InsightRules.safe(5)).isEqualTo(5);
	}

	@Test
	void trendAndWarnings() {
		List<Point> down = List.of(new Point("w1", 40, 30), new Point("w2", 40, 32), new Point("w3", 40, 31), new Point("w4", 40, 18),
				new Point("w5", 40, 15), new Point("w6", 40, 14));
		assertThat(InsightRules.trend(down)).isEqualTo("down");
		assertThat(InsightRules.warnings(down)).anyMatch(w -> w.startsWith("w6") && w.contains("35%"));
		assertThat(InsightRules.trend(List.of(new Point("a", 10, 5)))).isEqualTo("steady");
	}
}
