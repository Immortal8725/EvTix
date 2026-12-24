package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ChatTickRulesTest {
	@Test
	void savedMessagesAreDeliveredUntilSeenThenRead() {
		assertEquals("DELIVERED", SocialPhasesRules.tickState(false));
		assertEquals("READ", SocialPhasesRules.tickState(true));
		assertEquals("SENT", SocialPhasesRules.TICK_SENT);
	}
}
