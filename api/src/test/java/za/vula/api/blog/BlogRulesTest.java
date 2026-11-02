package za.vula.api.blog;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class BlogRulesTest {
	@Test
	void onlySuperAdminsOrGrantedWritersCanWrite() {
		assertTrue(BlogRules.canWrite("super_admin", false));
		assertTrue(BlogRules.canWrite("buyer", true));
		assertFalse(BlogRules.canWrite("admin", false));
		assertFalse(BlogRules.canWrite("organiser", false));
		assertFalse(BlogRules.canWrite(null, false));
	}

	@Test
	void slugsAreCleanAndSafe() {
		assertEquals("braai-day-in-soweto", BlogRules.slug("  Braai Day in Sowetó! "));
		assertEquals("x", BlogRules.slug("../x"));
		assertThrows(ApiException.class, () -> BlogRules.slug("!!!"));
		assertTrue(BlogRules.slug("a".repeat(300)).length() <= 120);
	}

	@Test
	void tagsAreNormalisedAndLimited() {
		assertEquals(List.of("amapiano", "cape-town"), BlogRules.tags("Amapiano, Cape Town, amapiano"));
		assertEquals(List.of("jazzscript"), BlogRules.tags(List.of("Jazz<script>")));
		assertThrows(ApiException.class, () -> BlogRules.tags("a,b,c,d,e,f,g"));
		assertEquals(List.of(), BlogRules.splitTags(null));
	}

	@Test
	void fieldLimitsAndCoverUrls() {
		assertThrows(ApiException.class, () -> BlogRules.title(" "));
		assertThrows(ApiException.class, () -> BlogRules.title("t".repeat(161)));
		assertThrows(ApiException.class, () -> BlogRules.excerpt("e".repeat(301)));
		assertNull(BlogRules.excerpt(" "));
		assertThrows(ApiException.class, () -> BlogRules.coverUrl("javascript:alert(1)"));
		assertThrows(ApiException.class, () -> BlogRules.coverUrl("http://plain.example/x.jpg"));
		assertEquals("https://cdn.azantix.co.za/a.jpg", BlogRules.coverUrl("https://cdn.azantix.co.za/a.jpg"));
		assertEquals(12, BlogRules.pageSize(null));
		assertEquals(50, BlogRules.pageSize(500));
	}
}
