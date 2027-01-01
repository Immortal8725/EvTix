package za.vula.api.engagement;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.shop.PostVideoRules;

/** Validation rules for event-feed Like, Save, Going and comments, and for videos on regular posts. */
class EventEngagementServiceTest {

	@Test
	void kindsAreNormalisedAndUnknownKindsRejected() {
		assertEquals("LIKE", EventEngagementRules.requireKind("like"));
		assertEquals("SAVE", EventEngagementRules.requireKind(" Save "));
		assertEquals("GOING", EventEngagementRules.requireKind("GOING"));
		assertThrows(ApiException.class, () -> EventEngagementRules.requireKind("LOVE"));
		assertThrows(ApiException.class, () -> EventEngagementRules.requireKind(null));
	}

	@Test
	void commentBodyMustBeOneToFiveHundredCharacters() {
		assertEquals("Sharp sharp", EventEngagementRules.requireCommentBody("  Sharp sharp "));
		assertThrows(ApiException.class, () -> EventEngagementRules.requireCommentBody("   "));
		assertThrows(ApiException.class, () -> EventEngagementRules.requireCommentBody(null));
		assertEquals(500, EventEngagementRules.requireCommentBody("a".repeat(500)).length());
		assertThrows(ApiException.class, () -> EventEngagementRules.requireCommentBody("a".repeat(501)));
	}

	@Test
	void batchIdsAreParsedDistinctlyAndCapped() {
		UUID a = UUID.randomUUID();
		UUID b = UUID.randomUUID();
		assertEquals(List.of(a, b), EventEngagementRules.parseIds(a + ", " + b + "," + a));
		assertTrue(EventEngagementRules.parseIds(null).isEmpty());
		assertTrue(EventEngagementRules.parseIds("").isEmpty());
		assertThrows(ApiException.class, () -> EventEngagementRules.parseIds("not-a-uuid"));
		StringBuilder many = new StringBuilder();
		for (int i = 0; i < 61; i++) many.append(UUID.randomUUID()).append(',');
		assertThrows(ApiException.class, () -> EventEngagementRules.parseIds(many.toString()));
	}

	@Test
	void onlyTheAuthorOrAnAdminCanDeleteAComment() {
		UUID author = UUID.randomUUID();
		assertTrue(EventEngagementRules.canDeleteComment(author, author, false));
		assertFalse(EventEngagementRules.canDeleteComment(UUID.randomUUID(), author, false));
		assertTrue(EventEngagementRules.canDeleteComment(UUID.randomUUID(), author, true));
		assertFalse(EventEngagementRules.canDeleteComment(null, author, false));
	}

	@Test
	void videoUrlsMustComeFromTheVideoUpload() {
		String supa = "https://abc.supabase.co/storage/v1/object/public/media/posts/video/" + UUID.randomUUID() + "/" + UUID.randomUUID() + ".mp4";
		assertEquals(supa, PostVideoRules.cleanVideoUrl(supa));
		String local = "/api/v1/media/posts/video/" + UUID.randomUUID() + "/" + UUID.randomUUID() + ".webm";
		assertEquals(local, PostVideoRules.cleanVideoUrl(" " + local + " "));
		assertNull(PostVideoRules.cleanVideoUrl(null));
		assertNull(PostVideoRules.cleanVideoUrl("  "));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl("javascript:alert(1)//posts/video/x.mp4"));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl("https://evil.example.com/posts/video/a.mp4"));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl("https://abc.supabase.co/storage/v1/object/public/media/posts/video/a.exe"));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl("/api/v1/media/posts/video/../../secret.mp4"));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl("http://abc.supabase.co/storage/v1/object/public/media/posts/video/a.mp4"));
	}

	@Test
	void videoDurationIsCappedAtNinetySeconds() {
		String url = "/api/v1/media/posts/video/" + UUID.randomUUID() + "/" + UUID.randomUUID() + ".mp4";
		assertEquals(60, PostVideoRules.cleanDuration(url, 60));
		assertEquals(90, PostVideoRules.cleanDuration(url, 90));
		assertEquals(1, PostVideoRules.cleanDuration(url, 1));
		assertNull(PostVideoRules.cleanDuration(url, null));
		assertNull(PostVideoRules.cleanDuration(null, 90));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanDuration(url, 91));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanDuration(url, 0));
	}

	@Test
	void iphoneMovLinksFromTheVideoUploadAreAccepted() {
		String base = "/api/v1/media/posts/video/" + UUID.randomUUID() + "/" + UUID.randomUUID();
		assertEquals(base + ".mov", PostVideoRules.cleanVideoUrl(base + ".mov"));
		assertEquals(base + ".mp4", PostVideoRules.cleanVideoUrl(base + ".mp4"));
		assertThrows(ApiException.class, () -> PostVideoRules.cleanVideoUrl(base + ".avi"));
		byte[] mov = new byte[16];
		mov[4] = 'f'; mov[5] = 't'; mov[6] = 'y'; mov[7] = 'p'; mov[8] = 'q'; mov[9] = 't'; mov[10] = ' '; mov[11] = ' ';
		assertTrue(za.vula.api.follow.WallRules.isQuickTime(mov));
		mov[8] = 'i'; mov[9] = 's';
		assertFalse(za.vula.api.follow.WallRules.isQuickTime(mov));
		assertEquals(75, PostVideoRules.requireDuration(75, null));
		assertThrows(ApiException.class, () -> PostVideoRules.requireDuration(91, null));
	}
}
