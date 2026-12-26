package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.rsvp.RsvpService;
import za.vula.api.service.CatalogService;

/**
 * GPS pins and Google Maps links (V83) against a real Postgres migrated by Flyway V1..V83.
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55493/vula_gps (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class GpsLocationPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired ShopService shops;
	@Autowired RsvpService rsvp;
	@Autowired CatalogService catalog;
	@Autowired UserRepo users;

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "08" + digits.substring(0, 8)).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "gps" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	static String tag() {
		return UUID.randomUUID().toString().substring(0, 6);
	}

	static ShopService.UpsertShopRequest shopReq(String name, Double lat, Double lng, String mapsUrl, Boolean clear) {
		return new ShopService.UpsertShopRequest(name, null, "FOOD_MENU", "Shisa nyama", null, null, "Pretoria", "Pretoria",
				null, true, null, null, null, null, null, null, "restaurants", null, lat, lng, mapsUrl, clear);
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> shopOf(Map<String, Object> res) {
		return res.get("shop") instanceof Map ? (Map<String, Object>) res.get("shop") : res;
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> gatheringOf(Map<String, Object> res) {
		return res.get("gathering") instanceof Map ? (Map<String, Object>) res.get("gathering") : res;
	}

	static double d(Object o) {
		return ((Number) o).doubleValue();
	}

	@Test
	void flywayReachedV83AndColumnsExist() {
		// Later migrations (V84 ratings) sit on top of V83, so check that V83 itself was applied.
		Integer v83 = db.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success AND version = '83'", Map.of(), Integer.class);
		assertEquals(1, v83);
		Integer cols = db.queryForObject("""
				SELECT COUNT(*) FROM information_schema.columns
				WHERE (table_name = 'shops' AND column_name IN ('latitude', 'longitude', 'maps_url'))
				   OR (table_name = 'rsvp_gatherings' AND column_name IN ('latitude', 'longitude', 'maps_url'))
				   OR (table_name = 'events' AND column_name IN ('lat', 'lng', 'maps_url'))
				""", Map.of(), Integer.class);
		assertEquals(9, cols);
	}

	@Test
	void shopSavesReadsUpdatesAndClearsPinAndMapsLink() {
		UUID owner = newUser("GPS Shop Owner");
		String name = "GPS Lounge " + tag();
		Map<String, Object> created = shopOf(shops.createShop(owner, shopReq(name, -25.7479, 28.2293, "https://maps.app.goo.gl/AbC123", null)));
		UUID id = UUID.fromString(String.valueOf(created.get("id")));
		assertEquals(-25.7479, d(created.get("latitude")), 1e-9);
		assertEquals(28.2293, d(created.get("longitude")), 1e-9);
		assertEquals("https://maps.app.goo.gl/AbC123", created.get("mapsUrl"));

		Map<String, Object> read = shopOf(shops.getShopBySlug(String.valueOf(created.get("slug")), null));
		assertEquals(-25.7479, d(read.get("latitude")), 1e-9);
		assertEquals("https://maps.app.goo.gl/AbC123", read.get("mapsUrl"));

		// Update without location fields keeps the pin.
		Map<String, Object> kept = shopOf(shops.updateShop(owner, false, id, shopReq(name, null, null, null, null)));
		assertEquals(-25.7479, d(kept.get("latitude")), 1e-9);

		// Link only: coordinates cleared, link saved.
		Map<String, Object> linkOnly = shopOf(shops.updateShop(owner, false, id, shopReq(name, null, null, "https://www.google.com/maps/place/Loftus", null)));
		assertNull(linkOnly.get("latitude"));
		assertEquals("https://www.google.com/maps/place/Loftus", linkOnly.get("mapsUrl"));

		Map<String, Object> cleared = shopOf(shops.updateShop(owner, false, id, shopReq(name, null, null, null, true)));
		assertNull(cleared.get("latitude"));
		assertNull(cleared.get("longitude"));
		assertNull(cleared.get("mapsUrl"));

		// Older-style profile without any location still works and reads back nulls.
		Map<String, Object> plain = shopOf(shops.createShop(owner, shopReq("GPS Plain " + tag(), null, null, null, null)));
		assertNull(plain.get("latitude"));
		assertNull(plain.get("mapsUrl"));
	}

	@Test
	void shopRejectsBadPinsAndUnsafeLinks() {
		UUID owner = newUser("GPS Bad Owner");
		assertEquals(400, assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Half " + tag(), -25.7, null, null, null))).getStatus().value());
		assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Range " + tag(), -95.0, 28.2, null, null)));
		assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Lng " + tag(), -25.7, 181.0, null, null)));
		assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Http " + tag(), null, null, "http://maps.google.com/?q=1,2", null)));
		assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Js " + tag(), null, null, "javascript:alert(1)", null)));
		assertThrows(ApiException.class, () -> shops.createShop(owner, shopReq("Evil " + tag(), null, null, "https://evil.example/maps", null)));
	}

	static RsvpService.CreateRsvpRequest rsvpReq(String title, Double lat, Double lng, String mapsUrl) {
		return new RsvpService.CreateRsvpRequest("PARTY", null, title, "", null, "Main Hall", "Pretoria", null, "", "PUBLIC",
				null, null, null, null, null, "churches", "sunday-services", "Every Sunday · 09:00", lat, lng, mapsUrl);
	}

	@Test
	void rsvpGatheringSavesAndReadsPinAndMapsLink() {
		UUID host = newUser("GPS Host");
		Map<String, Object> g = gatheringOf(rsvp.create(host, rsvpReq("GPS Church " + tag(), -26.2041, 28.0473, "https://g.page/church")));
		assertEquals(-26.2041, d(g.get("latitude")), 1e-9);
		assertEquals(28.0473, d(g.get("longitude")), 1e-9);
		assertEquals("https://g.page/church", g.get("mapsUrl"));
		assertEquals("churches", g.get("sector"));

		Map<String, Object> plain = gatheringOf(rsvp.create(host, rsvpReq("GPS Plain Party " + tag(), null, null, null)));
		assertNull(plain.get("latitude"));
		assertNull(plain.get("mapsUrl"));

		assertThrows(ApiException.class, () -> rsvp.create(host, rsvpReq("Half " + tag(), null, 28.0, null)));
		assertThrows(ApiException.class, () -> rsvp.create(host, rsvpReq("Bad link " + tag(), null, null, "https://example.com")));
	}

	@Test
	void restaurantReservationSetupKeepsAndUpdatesPin() {
		UUID owner = newUser("GPS Restaurateur");
		Map<String, Object> shop = shopOf(shops.createShop(owner, shopReq("GPS Bistro " + tag(), null, null, null, null)));
		UUID shopId = UUID.fromString(String.valueOf(shop.get("id")));
		RsvpService.CreateRsvpRequest first = new RsvpService.CreateRsvpRequest("RESTAURANT", shopId, "Book a table", "", null, "", "",
				null, "", "PUBLIC", null, null, null, null, null, null, null, null, -33.9249, 18.4241, null);
		Map<String, Object> g1 = gatheringOf(rsvp.create(owner, first));
		assertEquals(-33.9249, d(g1.get("latitude")), 1e-9);
		// Re-saving without a pin keeps it.
		RsvpService.CreateRsvpRequest again = new RsvpService.CreateRsvpRequest("RESTAURANT", shopId, "Book a table", "", null, "", "",
				null, "", "PUBLIC", null, null, null, null, null, null, null, null, null, null, null);
		Map<String, Object> g2 = gatheringOf(rsvp.create(owner, again));
		assertEquals(-33.9249, d(g2.get("latitude")), 1e-9);
	}

	@Test
	void eventSavesPinAliasesAndMapsLink() {
		UUID owner = newUser("GPS Organiser");
		UUID org = UUID.randomUUID();
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email, status)
				VALUES (:id, :u, 'GPS Org', 'individual', 'Bank', '1234', 'Organiser', 'gps@example.com', 'approved')
				""", new MapSqlParameterSource("id", org).addValue("u", owner));
		User user = users.findById(owner).orElseThrow();

		Map<String, Object> body = new HashMap<>();
		body.put("title", "GPS Concert " + tag());
		body.put("description", "Live music");
		body.put("category", "music");
		body.put("startDateTime", "2027-03-01T18:00:00+02:00");
		body.put("endDateTime", "2027-03-01T22:00:00+02:00");
		body.put("venueName", "Loftus Versfeld");
		body.put("venueAddress", "Kirkness Street");
		body.put("city", "Pretoria");
		body.put("latitude", -25.7533);
		body.put("longitude", 28.2229);
		body.put("mapsUrl", "https://maps.app.goo.gl/Loftus");
		Event e = catalog.createEvent(user, body);
		Map<String, Object> view = catalog.eventView(e, true);
		assertEquals(-25.7533, d(view.get("lat")), 1e-6);
		assertEquals(-25.7533, d(view.get("latitude")), 1e-6);
		assertEquals(28.2229, d(view.get("longitude")), 1e-6);
		assertEquals("https://maps.app.goo.gl/Loftus", view.get("mapsUrl"));
		String stored = db.queryForObject("SELECT maps_url FROM events WHERE id = :id", Map.of("id", e.getId()), String.class);
		assertEquals("https://maps.app.goo.gl/Loftus", stored);

		Map<String, Object> bad = new HashMap<>(body);
		bad.put("mapsUrl", "javascript:alert(1)");
		assertThrows(ApiException.class, () -> catalog.updateEvent(user, e.getId(), bad));

		Map<String, Object> half = new HashMap<>();
		half.put("latitude", -25.0);
		assertThrows(ApiException.class, () -> catalog.updateEvent(user, e.getId(), half));

		Map<String, Object> move = new HashMap<>();
		move.put("lat", -26.1);
		move.put("lng", 28.05);
		Event moved = catalog.updateEvent(user, e.getId(), move);
		assertEquals(-26.1, moved.getLat().doubleValue(), 1e-6);
		assertEquals("https://maps.app.goo.gl/Loftus", moved.getMapsUrl());

		Map<String, Object> clear = new HashMap<>();
		clear.put("clearLocation", true);
		Event cleared = catalog.updateEvent(user, e.getId(), clear);
		assertNull(cleared.getLat());
		assertNull(cleared.getLng());
		assertNull(cleared.getMapsUrl());
	}

	@Test
	void venuePickerCanReadPinsFromPublicShopBrowse() {
		UUID owner = newUser("GPS Venue Owner");
		String name = "GPS Venue Lounge " + tag();
		shops.createShop(owner, shopReq(name, -25.7566, 28.2314, "https://maps.app.goo.gl/VenuePin", null));
		Map<String, Object> found = shops.browseShops(null, null, name, null, null, false, null).stream()
				.filter(r -> name.equals(r.get("name"))).findFirst().orElseThrow();
		assertEquals(-25.7566, d(found.get("latitude")), 1e-9);
		assertEquals(28.2314, d(found.get("longitude")), 1e-9);
		assertEquals("https://maps.app.goo.gl/VenuePin", found.get("mapsUrl"));
		assertEquals("Pretoria", found.get("city"));
	}
}
