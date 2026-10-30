package za.vula.api.rewards;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class RewardRulesTest {
	@Test
	void pointsAndTiers() {
		assertEquals(50, RewardRules.points("attend"));
		assertEquals(100, RewardRules.points("referral"));
		assertThrows(IllegalArgumentException.class, () -> RewardRules.points("spam"));
		assertEquals("Newbie", RewardRules.tier(0));
		assertEquals("Jol-goer", RewardRules.tier(150));
		assertEquals("Legend", RewardRules.tier(5000));
		assertEquals(100, RewardRules.toNext(50));
		assertEquals(0, RewardRules.toNext(1000));
	}

	@Test
	void friendsGoingNeedsBothSides() {
		assertTrue(RewardRules.showFriend(true, true));
		assertFalse(RewardRules.showFriend(true, false));
		assertFalse(RewardRules.showFriend(false, true));
	}
}
