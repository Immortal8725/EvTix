package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class PostComposerRulesTest {

	@Test
	void feelingIsCanonicalisedAndUnknownFeelingsAreRejected() {
		assertNull(PostComposerRules.cleanFeeling(null));
		assertNull(PostComposerRules.cleanFeeling("  "));
		assertEquals("Excited", PostComposerRules.cleanFeeling("excited"));
		assertEquals("Travelling", PostComposerRules.cleanFeeling("Feeling Travelling"));
		assertThrows(ApiException.class, () -> PostComposerRules.cleanFeeling("<script>"));
	}

	@Test
	void backgroundIsAllowlistedAndDroppedForPhotoPosts() {
		assertEquals("gold-obsidian", PostComposerRules.cleanBackground("Gold-Obsidian", false));
		assertNull(PostComposerRules.cleanBackground("none", false));
		assertNull(PostComposerRules.cleanBackground("sunset", true));
		assertThrows(ApiException.class, () -> PostComposerRules.cleanBackground("url(javascript:alert(1))", false));
	}

	@Test
	void taggedHandlesAreNormalisedDeduplicatedAndValidated() {
		assertEquals(List.of("thabo.m", "naledi"), PostComposerRules.cleanTaggedHandles(List.of("@Thabo.M", "naledi", "thabo.m")));
		assertTrue(PostComposerRules.cleanTaggedHandles(null).isEmpty());
		assertThrows(ApiException.class, () -> PostComposerRules.cleanTaggedHandles(List.of("bad handle")));
		assertThrows(ApiException.class, () -> PostComposerRules.cleanTaggedHandles(
				List.of("aaa1", "aaa2", "aaa3", "aaa4", "aaa5", "aaa6", "aaa7", "aaa8", "aaa9", "aa10", "aa11")));
	}

	@Test
	void taggedHandlesRoundTripThroughStorage() {
		String stored = PostComposerRules.encodeTaggedHandles(List.of("thabo.m", "naledi"));
		assertEquals("[\"thabo.m\",\"naledi\"]", stored);
		assertEquals(List.of("thabo.m", "naledi"), PostComposerRules.decodeTaggedHandles(stored));
		assertEquals(List.of("a_b"), PostComposerRules.decodeTaggedHandles("@a_b"));
		assertTrue(PostComposerRules.decodeTaggedHandles(null).isEmpty());
		assertNull(PostComposerRules.encodeTaggedHandles(List.of()));
	}
}
