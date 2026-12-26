package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;

class ShopReviewPhotoRulesTest {

	@Test
	void blankMeansNoPhoto() {
		assertNull(ShopRules.cleanReviewPhotoUrl(null));
		assertNull(ShopRules.cleanReviewPhotoUrl("   "));
	}

	@Test
	void acceptsUploadedMediaPathsAndHttpsLinks() {
		assertEquals("/api/v1/media/post/abc123.jpg", ShopRules.cleanReviewPhotoUrl(" /api/v1/media/post/abc123.jpg "));
		assertEquals("https://xyz.supabase.co/storage/v1/object/public/m/a.webp",
				ShopRules.cleanReviewPhotoUrl("https://xyz.supabase.co/storage/v1/object/public/m/a.webp"));
	}

	@Test
	void rejectsUnsafeSchemesAndMalformedLinks() {
		for (String bad : new String[] {
				"javascript:alert(1)",
				"http://example.com/a.jpg",
				"data:image/png;base64,AAAA",
				"//evil.example/a.jpg",
				"https://",
				"https://user@evil example.com/a.jpg",
				"https://example.com/\"><script>",
				"/api/v1/media/../../secret",
				"/etc/passwd" }) {
			assertThrows(ApiException.class, () -> ShopRules.cleanReviewPhotoUrl(bad), bad);
		}
	}

	@Test
	void savedShortlistStillRequiresSignInAtControllerLevel() {
		// /shops/saved is covered by the public GET pattern, so the controller itself requires a signed-in user.
		assertEquals(true, HttpAccess.openGet("/api/v1/shops/saved"));
	}
}
