package za.vula.api.seo;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.domain.Event;

class IndexNowPingerTest {

	private static Event event(String status, String country) {
		Event e = new Event();
		e.setSlug("gospel-night-1a2b");
		e.setStatus(status);
		e.setCountry(country);
		return e;
	}

	@Test
	void disabledWithoutKey() {
		assertFalse(new IndexNowPinger("", "https://www.azantix.co.za").enabled());
		assertFalse(new IndexNowPinger("short", "https://www.azantix.co.za").enabled());
		assertTrue(new IndexNowPinger("a1b2c3d4e5f6a7b8", "https://www.azantix.co.za").enabled());
	}

	@Test
	void onlyPublicSouthAfricanEvents() {
		assertTrue(IndexNowPinger.worthPinging(event("published", "ZA")));
		assertTrue(IndexNowPinger.worthPinging(event("cancelled", null)));
		assertFalse(IndexNowPinger.worthPinging(event("draft", "ZA")));
		assertFalse(IndexNowPinger.worthPinging(event("published", "NG")));
	}

	@Test
	void payloadFollowsIndexNowFormat() {
		var p = new IndexNowPinger("a1b2c3d4e5f6a7b8", "https://www.azantix.co.za/");
		String body = IndexNowPinger.payload("https://www.azantix.co.za", "a1b2c3d4e5f6a7b8", p.urlsFor(event("published", "ZA")));
		assertEquals("{\"host\":\"www.azantix.co.za\",\"key\":\"a1b2c3d4e5f6a7b8\",\"keyLocation\":\"https://www.azantix.co.za/indexnow-key.txt\","
				+ "\"urlList\":[\"https://www.azantix.co.za/events/gospel-night-1a2b\",\"https://www.azantix.co.za/sitemap.xml\"]}", body);
		assertEquals(List.of("https://www.azantix.co.za/events/gospel-night-1a2b", "https://www.azantix.co.za/sitemap.xml"),
				p.urlsFor(event("published", "ZA")));
	}

	@Test
	void noOpWhenDisabled() {
		assertDoesNotThrow(() -> new IndexNowPinger("", "https://www.azantix.co.za").eventChanged(event("published", "ZA")));
	}
}
