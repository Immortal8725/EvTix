package za.vula.api.media;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;
import za.vula.api.security.AuthUser;

/** Post and shop photo uploads: any signed-in member may upload; bytes, size and daily limit are checked. */
class PostImageUploadTest {
	@AfterEach
	void clear() {
		SecurityContextHolder.clearContext();
	}

	private static void signIn(String role) {
		AuthUser u = new AuthUser(UUID.randomUUID(), role, null, null, null, null);
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(u, null, List.of()));
	}

	private static ImageStore dbStore() {
		ImageStore store = mock(ImageStore.class);
		when(store.name()).thenReturn("database");
		when(store.url(anyString())).thenAnswer(a -> "/api/v1/media/" + a.getArgument(0));
		return store;
	}

	@Test
	void membersShopsAndOrganisersCanUploadAPostPhoto() throws Exception {
		byte[] img = MediaRulesTest.jpeg(2400, 1800);
		for (String role : List.of("buyer", "user", "member", "organizer", "crew")) {
			SecurityContextHolder.clearContext();
			signIn(role);
			ImageStore store = dbStore();
			NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
			when(db.queryForObject(anyString(), any(SqlParameterSource.class), eq(Long.class))).thenReturn(0L);
			MediaService svc = new MediaService(db, store);
			var r = svc.uploadPostImage(img);
			String url = String.valueOf(r.get("url"));
			assertTrue(url.startsWith("/api/v1/media/post/"), role + " -> " + url);
			assertTrue(GalleryRules.safeKey(url.substring("/api/v1/media/".length())), "served by the public media route");
			assertEquals(ImageProcessor.POSTER_EDGE, r.get("width"));
			verify(store, times(2)).put(startsWith("post/"), any(), eq("image/jpeg"));
		}
	}

	@Test
	void signedOutAndDoorStaffCannotUpload() throws Exception {
		ImageStore store = dbStore();
		MediaService svc = new MediaService(mock(NamedParameterJdbcTemplate.class), store);
		byte[] img = MediaRulesTest.jpeg(600, 600);
		ApiException out = assertThrows(ApiException.class, () -> svc.uploadPostImage(img));
		assertEquals(401, out.getStatus().value());
		for (String role : List.of("staff", "scanner", "supervisor")) {
			SecurityContextHolder.clearContext();
			signIn(role);
			assertThrows(ApiException.class, () -> svc.uploadPostImage(img), role);
		}
		verify(store, never()).put(anyString(), any(), anyString());
	}

	@Test
	void rejectsNonImagesHeicAndOversizedFiles() {
		signIn("buyer");
		ImageStore store = dbStore();
		MediaService svc = new MediaService(mock(NamedParameterJdbcTemplate.class), store);
		assertThrows(ApiException.class, () -> svc.uploadPostImage("<svg onload=alert(1)>hello!!".getBytes(StandardCharsets.ISO_8859_1)));
		byte[] heic = "\0\0\0\u0018ftypheic\0\0\0\0".getBytes(StandardCharsets.ISO_8859_1);
		assertThrows(ApiException.class, () -> svc.uploadPostImage(heic));
		ApiException big = assertThrows(ApiException.class, () -> svc.uploadPostImage(new byte[ImageProcessor.POSTER_MAX_BYTES + 1]));
		assertTrue(big.getMessage().contains("5 MB"));
		verify(store, never()).put(anyString(), any(), anyString());
	}

	@Test
	void dailyLimitStopsRunawayUploads() throws Exception {
		signIn("buyer");
		ImageStore store = dbStore();
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		when(db.queryForObject(anyString(), any(SqlParameterSource.class), eq(Long.class)))
				.thenReturn((long) MediaService.POST_UPLOADS_PER_DAY);
		MediaService svc = new MediaService(db, store);
		assertThrows(ApiException.class, () -> svc.uploadPostImage(MediaRulesTest.jpeg(600, 600)));
		verify(store, never()).put(anyString(), any(), anyString());
	}

	@Test
	void mediaRouteServesPostPhotosButNotPathTricks() {
		String id = "123e4567-e89b-12d3-a456-426614174000";
		assertTrue(GalleryRules.safeKey("post/" + id + ".jpg"));
		assertTrue(GalleryRules.safeKey("post/" + id + "_t.jpg"));
		assertFalse(GalleryRules.safeKey("post/../" + id + ".jpg"));
		assertFalse(GalleryRules.safeKey("posts/" + id + ".jpg"));
		assertTrue(HttpAccess.openGet("/api/v1/media/post/" + id + ".jpg"));
		assertEquals("/api/v1/media/post/" + id + ".jpg", MediaService.siteRelative("http://127.0.0.1:18080/api/v1/media/post/" + id + ".jpg"));
		assertEquals("https://x.supabase.co/storage/v1/object/public/m/post/" + id + ".jpg",
				MediaService.siteRelative("https://x.supabase.co/storage/v1/object/public/m/post/" + id + ".jpg"));
	}
}
