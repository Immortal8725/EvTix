package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;
import za.vula.api.domain.Event;

class GuestCheckoutPolicyTest {
	@Test
	void smallEventsAllowGuests() {
		assertNull(GuestCheckoutPolicy.refusal(new Event()));
	}

	@Test
	void highDemandAndCampusNeedSignIn() {
		Event q = new Event();
		q.setQueueEnabled(true);
		assertNotNull(GuestCheckoutPolicy.refusal(q));
		Event big = new Event();
		big.setBigOnsale(true);
		assertNotNull(GuestCheckoutPolicy.refusal(big));
		Event campus = new Event();
		campus.setStudentGated(true);
		assertNotNull(GuestCheckoutPolicy.refusal(campus));
		assertNotNull(GuestCheckoutPolicy.refusal(null));
	}
}
