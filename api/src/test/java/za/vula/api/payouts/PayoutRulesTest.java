package za.vula.api.payouts;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class PayoutRulesTest {
	@Test
	void bankDetailsAreChecked() {
		var c = BankRules.check("Capitec", "", "1234 567 890", "savings", "  Nomsa  Live ");
		assertEquals("470010", c.branchCode(), "universal branch code is filled in");
		assertEquals("1234567890", c.accountNumber());
		assertEquals("7890", c.last4());
		assertEquals("Nomsa Live", c.holder());
		assertThrows(RuntimeException.class, () -> BankRules.check("Bank of Nowhere", "", "1234567890", "cheque", "A B"));
		assertThrows(RuntimeException.class, () -> BankRules.check("fnb", "", "12345", "cheque", "A B"));
		assertThrows(RuntimeException.class, () -> BankRules.check("fnb", "", "1111111111", "cheque", "A B"));
		assertThrows(RuntimeException.class, () -> BankRules.check("fnb", "12", "1234567890", "cheque", "A B"));
		assertThrows(RuntimeException.class, () -> BankRules.check("fnb", "", "1234567890", "crypto", "A B"));
		assertThrows(RuntimeException.class, () -> BankRules.check("fnb", "", "1234567890", "cheque", ""));
	}

	@Test
	void onlyLastFourAreShown() {
		assertEquals("•••• 4412", BankRules.mask("4412"));
		assertNull(BankRules.mask(null));
	}

	@Test
	void exportIsBankReadyAndFormulaSafe() {
		var lines = List.of(
				new PayoutProvider.PayoutLine("p1", "Nomsa Live", "Nomsa Live Pty Ltd", "Capitec", "470010", "1234567890", "cheque",
						new BigDecimal("1500.5"), PayoutExport.reference("PB261015080000")),
				new PayoutProvider.PayoutLine("p2", "Evil", "=HYPERLINK(\"x\")", "FNB", "250655", "62000000001", "savings",
						new BigDecimal("10"), "AZANTIX PB1"));
		String csv = PayoutExport.csv("PB261015080000", lines);
		assertTrue(csv.startsWith(PayoutExport.HEADER + "\r\n"));
		assertTrue(csv.contains("\"Nomsa Live Pty Ltd\",\"Capitec\",\"470010\",\"1234567890\",\"cheque\",1500.50,"));
		assertTrue(csv.contains("\"'=HYPERLINK(\"\"x\"\")\""), "formula is defused and quotes escaped");
		assertEquals(new BigDecimal("1510.5"), PayoutExport.total(lines));
		assertTrue(PayoutExport.reference("PB261015080000").length() <= 20);
	}

	@Test
	void noMoneyMovesByDefault() {
		assertFalse(new PayoutProvider.Disabled().live());
		assertThrows(IllegalStateException.class, () -> new PayoutProvider.Disabled().submit("x", List.of()));
		if (System.getenv("VULA_PAYOUTS_LIVE") == null) assertFalse(PayoutService.liveFlag());
	}

	@Test
	void bankNamesDisplayNicely() {
		assertEquals("FNB", PayoutService.display("fnb"));
		assertEquals("Standard Bank", PayoutService.display("standard bank"));
		assertEquals("Capitec", PayoutService.display("capitec"));
	}
}
