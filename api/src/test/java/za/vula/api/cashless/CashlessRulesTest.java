package za.vula.api.cashless;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class CashlessRulesTest {
	@Test
	void topupLimits() {
		assertThat(CashlessRules.topupProblem(500, 0)).contains("at least");
		assertThat(CashlessRules.topupProblem(300_000, 0)).contains("at most");
		assertThat(CashlessRules.topupProblem(100_000, 450_000)).contains("R5 000");
		assertThat(CashlessRules.topupProblem(5_000, 0)).isNull();
	}

	@Test
	void offlineSafeCharges() {
		assertThat(CashlessRules.chargeProblem(5_000, 1_000, false, 0)).contains("Not enough");
		assertThat(CashlessRules.chargeProblem(40_000, 100_000, true, 0)).contains("R300");
		assertThat(CashlessRules.chargeProblem(20_000, 200_000, true, 90_000)).contains("sync");
		assertThat(CashlessRules.chargeProblem(20_000, 200_000, true, 10_000)).isNull();
		assertThat(CashlessRules.chargeProblem(90_000, 200_000, false, 0)).isNull();
	}

	@Test
	void refundAndTags() {
		assertThat(CashlessRules.refundable(50)).isZero();
		assertThat(CashlessRules.refundable(1_250)).isEqualTo(1_250);
		assertThat(CashlessRules.hashTag("04:a2:3b:c1")).isEqualTo(CashlessRules.hashTag("04A23BC1")).hasSize(64);
		assertThatThrownBy(() -> CashlessRules.hashTag("12")).isInstanceOf(IllegalArgumentException.class);
		assertThat(CashlessRules.cents("50.5")).isEqualTo(5_050);
		assertThatThrownBy(() -> CashlessRules.cents("1.234")).isInstanceOf(IllegalArgumentException.class);
	}
}
