package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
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
import za.vula.api.rsvp.RsvpService;

/**
 * Sectors & sub-categories (V82) against a real Postgres migrated by Flyway V1..V82.
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55493/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class SectorsPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired ShopService shops;
	@Autowired RsvpService rsvp;

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "08" + digits.substring(0, 8)).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "sc" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	static ShopService.UpsertShopRequest req(String name, String type, String bio, String sector, String sub) {
		return new ShopService.UpsertShopRequest(name, null, type, bio, null, null, "Pretoria", "Pretoria", null, true,
				null, null, null, null, null, null, sector, sub);
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> shopOf(Map<String, Object> res) {
		return res.get("shop") instanceof Map ? (Map<String, Object>) res.get("shop") : res;
	}

	@Test
	void flywayReachedV82AndColumnsExist() {
		// Later migrations (V83 GPS, V84 ratings) sit on top of V82, so check that V82 itself was applied.
		Integer v82 = db.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success AND version = '82'", Map.of(), Integer.class);
		assertEquals(1, v82);
		Integer cols = db.queryForObject("""
				SELECT COUNT(*) FROM information_schema.columns
				WHERE (table_name = 'shops' AND column_name IN ('sector', 'sub_category'))
				   OR (table_name = 'rsvp_gatherings' AND column_name IN ('sector', 'sub_category', 'service_schedule'))
				""", Map.of(), Integer.class);
		assertEquals(5, cols);
	}

	@Test
	void storesSectorChoiceAndFiltersBrowseBySectorAndSubcategory() {
		UUID owner = newUser("Sector Owner");
		String tag = UUID.randomUUID().toString().substring(0, 6);
		Map<String, Object> restaurant = shopOf(shops.createShop(owner, req("Sector Lounge " + tag, "FOOD_MENU", "Cocktails", "restaurants", "lounges-bars")));
		assertEquals("restaurants", restaurant.get("sector"));
		assertEquals("lounges-bars", restaurant.get("subCategory"));

		// Older-style profile without a sector: placed automatically.
		Map<String, Object> kota = shopOf(shops.createShop(owner, req("Sector Kota " + tag, "FOOD_MENU", "Kotas and chips", null, null)));
		assertNull(kota.get("sector"));
		Map<String, Object> svc = shopOf(shops.createShop(owner, req("Sector DJ " + tag, "SERVICES", "DJ and sound", null, null)));

		List<Map<String, Object>> restaurants = shops.browseShops(null, null, "Sector", null, null, false, null, "restaurants", null);
		assertTrue(restaurants.stream().anyMatch(r -> restaurant.get("id").equals(r.get("id"))));
		assertTrue(restaurants.stream().noneMatch(r -> kota.get("id").equals(r.get("id"))));

		List<Map<String, Object>> lounges = shops.browseShops(null, null, "Sector", null, null, false, null, "restaurants", "lounges-bars");
		assertTrue(lounges.stream().anyMatch(r -> restaurant.get("id").equals(r.get("id"))));
		List<Map<String, Object>> fine = shops.browseShops(null, null, "Sector", null, null, false, null, "restaurants", "fine-dining");
		assertTrue(fine.stream().noneMatch(r -> restaurant.get("id").equals(r.get("id"))));

		List<Map<String, Object>> shopSector = shops.browseShops(null, null, "Sector", null, null, false, null, "shops", "food-treats");
		assertTrue(shopSector.stream().anyMatch(r -> kota.get("id").equals(r.get("id"))));
		List<Map<String, Object>> services = shops.browseShops(null, null, "Sector", null, null, false, null, "services", null);
		assertTrue(services.stream().anyMatch(r -> svc.get("id").equals(r.get("id"))));

		assertThrows(ApiException.class, () -> shops.browseShops(null, null, null, null, null, false, null, "clubs", null));
		assertThrows(ApiException.class, () -> shops.createShop(owner, req("Bad " + tag, "PRODUCTS", "", "shops", "shisanyama")));

		// Update without sector keeps the stored choice.
		UUID rid = UUID.fromString(String.valueOf(restaurant.get("id")));
		Map<String, Object> kept = shopOf(shops.updateShop(owner, false, rid, req("Sector Lounge " + tag, "FOOD_MENU", "Cocktails", null, null)));
		assertEquals("restaurants", kept.get("sector"));
		Map<String, Object> moved = shopOf(shops.updateShop(owner, false, rid, req("Sector Lounge " + tag, "FOOD_MENU", "Cocktails", "shops", "food-treats")));
		assertEquals("shops", moved.get("sector"));
		assertEquals("food-treats", moved.get("subCategory"));
	}

	@SuppressWarnings("unchecked")
	@Test
	void churchGatheringStoresSectorSubcategoryAndRecurringSchedule() {
		UUID host = newUser("Pastor");
		Map<String, Object> created = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY", null, "Sunday Service " + UUID.randomUUID().toString().substring(0, 6), "", null, "Main Hall", "Pretoria",
				null, "", "PUBLIC", null, null, null, null, null, "churches", "sunday-services", "Every Sunday · 09:00"));
		Map<String, Object> g = created.get("gathering") instanceof Map ? (Map<String, Object>) created.get("gathering") : created;
		assertEquals("churches", g.get("sector"));
		assertEquals("sunday-services", g.get("subCategory"));
		assertEquals("Every Sunday · 09:00", g.get("serviceSchedule"));
	}
}
