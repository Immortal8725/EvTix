package za.vula.api.alerts;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class AlertRulesTest {
	@Test
	void forecastNeedsData() {
		assertThat(ForecastRules.of(List.of(5, 6), 11, 100, 10).enoughData()).isFalse();
		assertThat(ForecastRules.of(List.of(), 100, 100, 10).summary()).isEqualTo("Sold out");
	}

	@Test
	void forecastSellsOutWithRange() {
		var f = ForecastRules.of(List.of(10, 12, 8, 10, 11, 9, 10), 400, 500, 30);
		assertThat(f.sellsOutBeforeEvent()).isTrue();
		assertThat(f.daysToSellOut()).isEqualTo(10.0);
		assertThat(f.daysLow()).isLessThan(10.0);
		assertThat(f.daysHigh()).isGreaterThan(10.0);
		assertThat(f.summary()).startsWith("On track to sell out in about 10 days");
	}

	@Test
	void slowSalesAndMilestones() {
		var f = ForecastRules.of(List.of(1, 0, 2, 1), 50, 500, 10);
		assertThat(f.projectedSoldPct()).isEqualTo(12);
		assertThat(AlertRules.slowSales(f, 10)).isTrue();
		assertThat(AlertRules.slowSales(f, 40)).isFalse();
		assertThat(AlertRules.milestone(260, 500)).isEqualTo(50);
		assertThat(AlertRules.milestone(10, 500)).isZero();
		assertThat(AlertRules.lines("Jazz", 100, false, false, "", null)).containsExactly("🎉 Jazz is sold out!");
	}

	@Test
	void queueSpike() {
		assertThat(AlertRules.queueSpike(60, 240, 0)).isTrue();
		assertThat(AlertRules.queueSpike(30, 60, 0)).isFalse();
		assertThat(AlertRules.queueSpike(20, 240, 12)).isTrue();
	}
}
