package za.vula.api.media;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class PosterReplaceRulesTest {
	private static final String ID = "3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f";

	@Test
	void hostedPostersResolveToTheirKey() {
		assertEquals("banner/" + ID + ".jpg", GalleryRules.bannerKey("https://api.azantix.co.za/api/v1/media/banner/" + ID + ".jpg"));
		assertEquals("banner/" + ID + ".jpg",
				GalleryRules.bannerKey("https://x.supabase.co/storage/v1/object/public/media/banner/" + ID + ".jpg?v=2"));
		assertEquals("banner/" + ID + "_t.jpg", GalleryRules.bannerThumbKey("banner/" + ID + ".jpg"));
	}

	@Test
	void outsideLinksAndOtherMediaAreNeverDeleted() {
		assertNull(GalleryRules.bannerKey("https://example.com/poster.jpg"));
		assertNull(GalleryRules.bannerKey("https://api.azantix.co.za/api/v1/media/gallery/" + ID + ".jpg"));
		assertNull(GalleryRules.bannerKey(null));
	}
}
