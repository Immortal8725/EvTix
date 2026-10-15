package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.privacy.DeletionRules;
import za.vula.api.security.StaffPermission;

class DeletionRulesTest {
	@Test
	void placeholderPhoneFitsTheColumnAndIsNeverARealNumber() {
		String ph = DeletionRules.placeholderPhone(UUID.randomUUID());
		assertEquals(15, ph.length());
		assertTrue(DeletionRules.isPlaceholderPhone(ph));
		assertFalse(ph.matches("\\+?[0-9]+"));
	}

	@Test
	void blockersNameWhatMustBeSettledFirst() {
		assertTrue(DeletionRules.blockers(0, 0, 0).isEmpty());
		assertEquals(3, DeletionRules.blockers(1, 2, 1).size());
		assertTrue(DeletionRules.blockers(2, 0, 0).get(0).startsWith("2 ticket"));
	}

	@Test
	void processingIsSuperAdminOnly() {
		assertTrue(StaffPermission.DATA_DELETION.superAdminOnly());
	}
}
