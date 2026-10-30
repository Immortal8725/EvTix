package za.vula.api.pricing;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class PricingRulesTest {
	static BigDecimal r(String v) {
		return new BigDecimal(v);
	}

	@Test
	void config() {
		assertThat(PricingRules.configProblem(r("0"), r("1"), r("2"))).contains("paid");
		assertThat(PricingRules.configProblem(r("100"), r("120"), r("150"))).contains("Minimum");
		assertThat(PricingRules.configProblem(r("100"), r("80"), r("250"))).contains("double");
		assertThat(PricingRules.configProblem(r("100"), r("80"), r("150"))).isNull();
	}

	@Test
	void fastSalesRaiseWithinStepAndCap() {
		// 100 left, 10 days => need 10/day; selling 40/day => up, but max 10% per step.
		BigDecimal next = PricingRules.next(r("100"), r("100"), r("80"), r("150"), 40, 100, 10);
		assertThat(next).isEqualByComparingTo("110");
		assertThat(PricingRules.next(r("140"), r("145"), r("130"), r("150"), 40, 100, 10)).isEqualByComparingTo("150");
	}

	@Test
	void slowSalesLowerButNotBelowFloor() {
		BigDecimal next = PricingRules.next(r("100"), r("100"), r("95"), r("150"), 0, 100, 10);
		assertThat(next).isEqualByComparingTo("95");
		assertThat(PricingRules.next(r("100"), r("100"), r("80"), r("150"), 10, 100, 10)).isEqualByComparingTo("100");
	}

	@Test
	void labels() {
		assertThat(PricingRules.label(r("100"), r("110"))).contains("up").contains("R100");
		assertThat(PricingRules.label(r("100"), r("100"))).isEqualTo("Standard price");
	}
}
