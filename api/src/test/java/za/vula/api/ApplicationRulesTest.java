package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.applications.ApplicationRules;
import za.vula.api.common.ApiException;

class ApplicationRulesTest {
	@Test
	void normalisesBothVocabularies() {
		assertEquals("pending", ApplicationRules.normalise("pending_review"));
		assertEquals("pending", ApplicationRules.normalise("pending"));
		assertEquals("pending", ApplicationRules.normalise(null));
		assertEquals("declined", ApplicationRules.normalise("rejected"));
		assertEquals("declined", ApplicationRules.normalise("declined"));
		assertEquals("approved", ApplicationRules.normalise("approved"));
	}

	@Test
	void organiserNeedsBothReviews() {
		assertEquals("pending", ApplicationRules.organiserStatus("pending_review", "pending", false));
		assertEquals("pending", ApplicationRules.organiserStatus("approved", "pending", false));
		assertEquals("pending", ApplicationRules.organiserStatus("pending_review", "approved", false));
		assertEquals("approved", ApplicationRules.organiserStatus("approved", "approved", false));
		assertEquals("approved", ApplicationRules.organiserStatus("approved", null, true));
		assertEquals("declined", ApplicationRules.organiserStatus("rejected", "pending", false));
		assertEquals("declined", ApplicationRules.organiserStatus("approved", "declined", false));
		// A later re-application: business back in review, old declined request superseded by holding no role yet.
		assertEquals("pending", ApplicationRules.organiserStatus("pending_review", null, false));
	}

	@Test
	void nextStepsAndReapply() {
		assertTrue(ApplicationRules.nextStep("crew", "approved").contains("Crew"));
		assertTrue(ApplicationRules.nextStep("organizer", "declined").contains("send your application again"));
		assertTrue(ApplicationRules.nextStep("vendor", "pending").contains("super admin"));
		assertTrue(ApplicationRules.canReapply("declined"));
		assertFalse(ApplicationRules.canReapply("pending"));
		assertFalse(ApplicationRules.canReapply("approved"));
		assertEquals("Door supervisor", ApplicationRules.label("supervisor"));
	}

	@Test
	void declineNeedsAUsableReason() {
		assertThrows(ApiException.class, () -> ApplicationRules.declineReason(null));
		assertThrows(ApiException.class, () -> ApplicationRules.declineReason("  no "));
		assertThrows(ApiException.class, () -> ApplicationRules.declineReason("x".repeat(301)));
		assertEquals("Upload your PSIRA certificate", ApplicationRules.declineReason("  Upload your PSIRA certificate "));
	}
}
