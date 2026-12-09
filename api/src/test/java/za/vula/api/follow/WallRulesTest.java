package za.vula.api.follow;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.ByteBuffer;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class WallRulesTest {
	@Test
	void youtubeLinksBecomeNoCookieEmbeds() {
		for (String url : new String[] {"https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3",
				"https://youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/embed/dQw4w9WgXcQ"}) {
			var e = WallRules.parseEmbed(url);
			assertEquals("youtube", e.source());
			assertEquals("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", e.embedUrl());
		}
	}

	@Test
	void tiktokAndInstagram() {
		assertEquals("https://www.tiktok.com/player/v1/7301234567890123456",
				WallRules.parseEmbed("https://www.tiktok.com/@azantix/video/7301234567890123456").embedUrl());
		assertEquals("https://www.instagram.com/reel/C1abcDEF23/embed", WallRules.parseEmbed("https://www.instagram.com/reel/C1abcDEF23/").embedUrl());
		assertThrows(ApiException.class, () -> WallRules.parseEmbed("https://vm.tiktok.com/ZMabc/"));
	}

	@Test
	void otherHostsAndTricksAreRejected() {
		for (String url : new String[] {"http://youtu.be/dQw4w9WgXcQ", "https://evil.com/watch?v=dQw4w9WgXcQ",
				"https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "https://user@youtube.com/watch?v=dQw4w9WgXcQ",
				"https://www.youtube.com/watch?v=<script>", "javascript:alert(1)", "", "https://vimeo.com/123"}) {
			assertThrows(ApiException.class, () -> WallRules.parseEmbed(url), url);
		}
	}

	static byte[] mp4(int timescale, int duration) {
		ByteBuffer b = ByteBuffer.allocate(120);
		b.putInt(20).put("ftypisom".getBytes()).putInt(0).putInt(0);
		b.putInt(108).put("moov".getBytes());
		b.putInt(100).put("mvhd".getBytes()).put((byte) 0).put(new byte[3]).putInt(0).putInt(0).putInt(timescale).putInt(duration);
		return b.array();
	}

	@Test
	void uploadsAreSniffedAndCapped() {
		byte[] ok = mp4(1000, 45_000);
		assertEquals("video/mp4", WallRules.videoType(ok, ok.length));
		assertEquals(45, WallRules.mp4Seconds(ok));
		assertEquals(61, WallRules.mp4Seconds(mp4(600, 36_300)));
		assertThrows(ApiException.class, () -> WallRules.requireDuration(61, 10));
		assertEquals(30, WallRules.requireDuration(null, 30));
		assertThrows(ApiException.class, () -> WallRules.requireDuration(null, null));
		assertEquals("video/webm", WallRules.videoType(new byte[] {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 0}, 5));
		assertThrows(ApiException.class, () -> WallRules.videoType("GIF89a......".getBytes(), 12));
		assertThrows(ApiException.class, () -> WallRules.videoType(ok, WallRules.MAX_BYTES + 1));
	}

	@Test
	void captionAndReports() {
		assertEquals("At the park on Friday", WallRules.updateText(" At the park on Friday "));
		assertThrows(ApiException.class, () -> WallRules.updateText(""));
		assertThrows(ApiException.class, () -> WallRules.updateText(12));
		assertThrows(ApiException.class, () -> WallRules.updateText("x".repeat(281)));
		assertNull(WallRules.caption("  "));
		assertThrows(ApiException.class, () -> WallRules.caption("x".repeat(281)));
		assertEquals("spam", WallRules.reportReason(" Spam "));
		assertThrows(ApiException.class, () -> WallRules.reportReason("dislike"));
	}
}
