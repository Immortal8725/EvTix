package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.shop.PostEngagementRules;
import za.vula.api.shop.PostEngagementRules.Action;

class PostEngagementRulesTest {

	@Test
	void acceptsTheFiveSupportedReactionsAndNormalisesAliases() {
		for (String e : PostEngagementRules.EMOJIS) {
			assertEquals(e, PostEngagementRules.requireEmoji(e));
			assertEquals(e, PostEngagementRules.requireEmoji(e.toLowerCase()));
		}
		assertEquals("HEART", PostEngagementRules.requireEmoji("❤️"));
		assertEquals("FIRE", PostEngagementRules.requireEmoji("🔥"));
		assertEquals("HYPE", PostEngagementRules.requireEmoji("🙌"));
		ApiException unknown = assertThrows(ApiException.class, () -> PostEngagementRules.requireEmoji("THUMBS"));
		assertEquals(400, unknown.getStatus().value());
		assertThrows(ApiException.class, () -> PostEngagementRules.requireEmoji(" "));
		assertThrows(ApiException.class, () -> PostEngagementRules.requireEmoji(null));
	}

	@Test
	void reactionsAddSwitchAndToggleOff() {
		assertEquals(Action.ADD, PostEngagementRules.nextAction(null, "HEART"));
		assertEquals("HEART", PostEngagementRules.nextReaction(null, "HEART"));

		assertEquals(Action.SWITCH, PostEngagementRules.nextAction("HEART", "FIRE"));
		assertEquals("FIRE", PostEngagementRules.nextReaction("HEART", "FIRE"));

		assertEquals(Action.REMOVE, PostEngagementRules.nextAction("FIRE", "FIRE"));
		assertNull(PostEngagementRules.nextReaction("FIRE", "FIRE"));
	}

	@Test
	void reactionCountsStartAtZeroForEveryEmojiAndTotalUp() {
		Map<String, Integer> counts = PostEngagementRules.emptyCounts();
		assertEquals(5, counts.size());
		assertEquals(0, PostEngagementRules.total(counts));
		counts.put("HEART", 2);
		counts.put("HYPE", 3);
		assertEquals(5, PostEngagementRules.total(counts));
	}

	@Test
	void commentsAreTrimmedAndValidated() {
		assertEquals("Lekker!", PostEngagementRules.requireCommentBody("  Lekker!  "));
		ApiException blank = assertThrows(ApiException.class, () -> PostEngagementRules.requireCommentBody("   \n "));
		assertEquals(400, blank.getStatus().value());
		assertThrows(ApiException.class, () -> PostEngagementRules.requireCommentBody(null));
		assertEquals(1000, PostEngagementRules.requireCommentBody("a".repeat(1000)).length());
		ApiException tooLong = assertThrows(ApiException.class, () -> PostEngagementRules.requireCommentBody("a".repeat(1001)));
		assertEquals(400, tooLong.getStatus().value());
	}

	@Test
	void commentDeletionIsAllowedForAuthorPostOwnerOrAdminOnly() {
		UUID author = UUID.randomUUID();
		UUID postOwner = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();
		assertTrue(PostEngagementRules.canDeleteComment(author, author, postOwner, false));
		assertTrue(PostEngagementRules.canDeleteComment(postOwner, author, postOwner, false));
		assertTrue(PostEngagementRules.canDeleteComment(stranger, author, postOwner, true));
		assertFalse(PostEngagementRules.canDeleteComment(stranger, author, postOwner, false));
		assertFalse(PostEngagementRules.canDeleteComment(null, author, postOwner, true));
	}
}
