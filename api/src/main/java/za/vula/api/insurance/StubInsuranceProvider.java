package za.vula.api.insurance;

import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Test-mode provider: no money moves to an underwriter. Replace with a real provider when keys are supplied. */
@Component
public class StubInsuranceProvider implements InsuranceProvider {
	@Override
	public String name() {
		return "stub";
	}

	@Override
	public Quote quote(BigDecimal orderTotal) {
		return new Quote(InsuranceRules.premium(orderTotal), orderTotal);
	}

	@Override
	public String bind(String orderRef, BigDecimal premium, BigDecimal cover) {
		return "STUB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
	}

	@Override
	public Decision claim(String policyRef, String reason, String detail) {
		boolean ok = InsuranceRules.AUTO.contains(reason);
		return new Decision(ok, ok ? "Approved (test mode)" : "Sent for manual review");
	}
}
