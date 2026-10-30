package za.vula.api.insurance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class InsuranceRulesTest {
	@Test
	void premium() {
		assertThat(InsuranceRules.premium(new BigDecimal("50"))).isEqualByComparingTo("10");
		assertThat(InsuranceRules.premium(new BigDecimal("450"))).isEqualByComparingTo("32");
	}

	@Test
	void claims() {
		assertThat(InsuranceRules.claimProblem("bored", "active", false, false)).contains("reason");
		assertThat(InsuranceRules.claimProblem("illness", "quoted", false, false)).contains("no active");
		assertThat(InsuranceRules.claimProblem("illness", "active", false, true)).contains("scanned");
		assertThat(InsuranceRules.claimProblem("weather", "active", true, false)).contains("After the event");
		assertThat(InsuranceRules.claimProblem("illness", "active", true, false)).isNull();
	}

	@Test
	void stubDecides() {
		var stub = new StubInsuranceProvider();
		assertThat(stub.claim("x", "illness", null).approved()).isTrue();
		assertThat(stub.claim("x", "other", null).approved()).isFalse();
		assertThat(stub.bind("o", BigDecimal.TEN, BigDecimal.TEN)).startsWith("STUB-");
	}
}
