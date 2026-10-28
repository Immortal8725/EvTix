package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import za.vula.api.applications.ApplicationRules;
import za.vula.api.applications.ApplicationRules.Decision;
import za.vula.api.common.ApiException;

class ApproveIdempotencyTest {
	@Test
	void organiserApproveTwiceIsSuccess() {
		assertEquals(Decision.APPLY, ApplicationRules.organiserReview("pending_review", true));
		assertEquals(Decision.ALREADY_DONE, ApplicationRules.organiserReview("approved", true));
		assertEquals(Decision.APPLY, ApplicationRules.organiserReview("rejected", true));
		assertEquals(Decision.ALREADY_DONE, ApplicationRules.organiserReview("rejected", false));
		assertThrows(ApiException.class, () -> ApplicationRules.organiserReview("suspended", true));
	}

	@Test
	void roleRequestApproveTwiceIsSuccess() {
		assertEquals(Decision.APPLY, ApplicationRules.roleRequest("pending", true));
		assertEquals(Decision.ALREADY_DONE, ApplicationRules.roleRequest("approved", true));
		assertEquals(Decision.ALREADY_DONE, ApplicationRules.roleRequest("declined", false));
		assertThrows(ApiException.class, () -> ApplicationRules.roleRequest("approved", false));
		assertThrows(ApiException.class, () -> ApplicationRules.roleRequest("declined", true));
	}

	@Test
	void organiserApprovedOnlyWhenBusinessAndRoleThrough() {
		assertEquals(ApplicationRules.PENDING, ApplicationRules.organiserStatus("pending_review", "approved", true));
		assertEquals(ApplicationRules.APPROVED, ApplicationRules.organiserStatus("approved", null, true));
	}
}
