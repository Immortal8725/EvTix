package za.vula.api.media;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

/** Event poster uploads: type, size, metadata stripping, resizing and who may upload. */
class PosterUploadTest {
	@AfterEach
	void clear() {
		SecurityContextHolder.clearContext();
	}

	static byte[] webpFixture() throws Exception {
		try (var in = PosterUploadTest.class.getResourceAsStream("/media/poster.webp")) {
			return in.readAllBytes();
		}
	}

	@Test
	void acceptsWebpPosterAndStripsMetadata() throws Exception {
		byte[] raw = webpFixture();
		assertEquals("webp", ImageProcessor.sniff(raw));
		assertTrue(new String(raw, StandardCharsets.ISO_8859_1).contains("TestCam"), "fixture should carry EXIF");
		ImageProcessor.Processed p = ImageProcessor.processPoster(raw);
		String out = new String(p.full(), StandardCharsets.ISO_8859_1);
		assertFalse(out.contains("Exif"));
		assertFalse(out.contains("TestCam"));
		BufferedImage img = ImageIO.read(new ByteArrayInputStream(p.full()));
		assertEquals(640, img.getWidth());
		assertEquals(360, img.getHeight());
		// Output is always a fresh JPEG.
		assertEquals("jpeg", ImageProcessor.sniff(p.full()));
	}

	@Test
	void resizesLargePostersToWebSize() throws Exception {
		ImageProcessor.Processed p = ImageProcessor.processPoster(MediaRulesTest.jpeg(3200, 1800));
		assertEquals(ImageProcessor.POSTER_EDGE, p.width());
		assertEquals(900, p.height());
		BufferedImage t = ImageIO.read(new ByteArrayInputStream(p.thumb()));
		assertEquals(ImageProcessor.THUMB_EDGE, t.getWidth());
	}

	@Test
	void posterLimitIsFiveMegabytes() {
		ApiException ex = assertThrows(ApiException.class, () -> ImageProcessor.processPoster(new byte[ImageProcessor.POSTER_MAX_BYTES + 1]));
		assertTrue(ex.getMessage().contains("5 MB"));
	}

	@Test
	void rejectsHeicAndNonImages() {
		byte[] heic = "\0\0\0\u0018ftypheic\0\0\0\0".getBytes(StandardCharsets.ISO_8859_1);
		ApiException ex = assertThrows(ApiException.class, () -> ImageProcessor.processPoster(heic));
		assertTrue(ex.getMessage().contains("JPG, PNG or WebP"));
		assertThrows(ApiException.class, () -> ImageProcessor.processPoster("<svg onload=alert(1)>hello".getBytes()));
	}

	@Test
	void galleryPhotosStillRejectWebp() throws Exception {
		assertThrows(ApiException.class, () -> ImageProcessor.process(webpFixture()));
	}

	private static void signIn(String role) {
		AuthUser u = new AuthUser(UUID.randomUUID(), role, null, null, null, null);
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(u, null, List.of()));
	}

	@Test
	void onlyOrganisersCanUploadAPoster() throws Exception {
		ImageStore store = mock(ImageStore.class);
		MediaService svc = new MediaService(mock(NamedParameterJdbcTemplate.class), store);
		byte[] img = MediaRulesTest.jpeg(800, 450);
		for (String role : List.of("buyer", "crew", "scanner", "staff")) {
			signIn(role);
			assertThrows(ApiException.class, () -> svc.uploadBanner(img), role);
		}
		verifyNoInteractions(store);
		signIn("organizer");
		when(store.name()).thenReturn("database");
		when(store.url(anyString())).thenAnswer(a -> "/api/v1/media/" + a.getArgument(0));
		var r = svc.uploadBanner(img);
		assertTrue(String.valueOf(r.get("url")).contains("banner/"));
		verify(store, times(2)).put(anyString(), any(), eq("image/jpeg"));
	}

	@Test
	void cannotAttachAPosterToSomeoneElsesEvent() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		when(db.queryForObject(anyString(), any(org.springframework.jdbc.core.namedparam.SqlParameterSource.class), eq(Long.class))).thenReturn(0L);
		ImageStore store = mock(ImageStore.class);
		MediaService svc = new MediaService(db, store);
		signIn("organizer");
		ApiException ex = assertThrows(ApiException.class, () -> svc.uploadEventBanner(UUID.randomUUID(), new byte[] {1}));
		assertTrue(ex.getMessage().contains("Not your event"));
		verifyNoInteractions(store);
	}
}
