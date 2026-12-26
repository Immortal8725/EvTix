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

/**
 * Saved Services & Shops shortlist and photo reviews against a real Postgres migrated by Flyway (through V80,
 * with V79 reserved for a parallel branch).
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55491/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class ShopSavesAndReviewPhotosPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired ShopService shops;

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "08" + digits.substring(0, 8)).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "sv" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	@SuppressWarnings("unchecked")
	UUID newShop(UUID owner, String type) {
		Map<String, Object> shop = shops.createShop(owner, new ShopService.UpsertShopRequest(
				"Saved Test " + type + " " + UUID.randomUUID().toString().substring(0, 6), null, type, "Bio", null, null,
				"Pretoria", "Pretoria", null, true, null, null, null, null, null, null, null, null));
		Object id = shop.get("id");
		if (id == null && shop.get("shop") instanceof Map<?, ?> inner) {
			id = ((Map<String, Object>) inner).get("id");
		}
		return UUID.fromString(String.valueOf(id));
	}

	String slugOf(UUID shopId) {
		return db.queryForObject("SELECT slug FROM shops WHERE id = :id", Map.of("id", shopId), String.class);
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> shopOf(Map<String, Object> detail) {
		return (Map<String, Object>) detail.get("shop");
	}

	@Test
	void flywayAppliedV80WithSavesTableAndReviewPhotoColumn() {
		Integer table = db.queryForObject(
				"SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'shop_saves'", Map.of(), Integer.class);
		assertEquals(1, table);
		Integer col = db.queryForObject(
				"SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'shop_ratings' AND column_name = 'photo_url'",
				Map.of(), Integer.class);
		assertEquals(1, col);
	}

	@Test
	void saveToggleAddsAndRemovesShortlistAndSavedListIsNewestFirst() throws InterruptedException {
		UUID owner = newUser("Owner");
		UUID fan = newUser("Fan");
		UUID service = newShop(owner, "SERVICES");
		UUID shop = newShop(owner, "FOOD_MENU");

		Map<String, Object> first = shops.toggleSave(fan, service);
		assertEquals(Boolean.TRUE, first.get("saved"));
		assertEquals(1L, ((Number) first.get("saveCount")).longValue());

		Thread.sleep(15);
		Map<String, Object> second = shops.toggleSave(fan, shop);
		assertEquals(Boolean.TRUE, second.get("saved"));

		List<Map<String, Object>> saved = shops.savedShops(fan);
		assertEquals(2, saved.size());
		assertEquals(shop.toString(), saved.get(0).get("id"), "newest saved first");
		assertEquals(service.toString(), saved.get(1).get("id"));
		assertEquals(Boolean.TRUE, saved.get(0).get("savedByMe"));

		// Browse and detail expose saveCount, and savedByMe only for signed-in viewers.
		Map<String, Object> detail = shopOf(shops.getShopBySlug(slugOf(service), fan));
		assertEquals(Boolean.TRUE, detail.get("savedByMe"));
		assertEquals(1, ((Number) detail.get("saveCount")).intValue());
		Map<String, Object> anon = shopOf(shops.getShopBySlug(slugOf(service), null));
		assertFalse(anon.containsKey("savedByMe"));
		assertEquals(1, ((Number) anon.get("saveCount")).intValue());
		Map<String, Object> other = shopOf(shops.getShopBySlug(slugOf(service), owner));
		assertEquals(Boolean.FALSE, other.get("savedByMe"));

		boolean listedSaved = shops.browseShops(null, null, null, null, null, false, fan).stream()
				.anyMatch(r -> service.toString().equals(r.get("id")) && Boolean.TRUE.equals(r.get("savedByMe")));
		assertTrue(listedSaved);
		boolean anonListed = shops.browseShops(null, null, null, null, null, false, null).stream()
				.anyMatch(r -> r.containsKey("savedByMe"));
		assertFalse(anonListed);

		Map<String, Object> unsaved = shops.toggleSave(fan, service);
		assertEquals(Boolean.FALSE, unsaved.get("saved"));
		assertEquals(0L, ((Number) unsaved.get("saveCount")).longValue());
		List<Map<String, Object>> after = shops.savedShops(fan);
		assertEquals(1, after.size());
		assertEquals(shop.toString(), after.get(0).get("id"));

		assertThrows(ApiException.class, () -> shops.toggleSave(fan, UUID.randomUUID()));
	}

	@Test
	@SuppressWarnings("unchecked")
	void reviewAcceptsOptionalPhotoAndRejectsUnsafeLinks() {
		UUID owner = newUser("Review Owner");
		UUID fan = newUser("Reviewer");
		UUID shop = newShop(owner, "SERVICES");

		Map<String, Object> res = shops.rateShop(fan, shop,
				new ShopService.RateShopRequest(5, "Great DJ", true, "/api/v1/media/post/abc123def456.jpg"));
		List<Map<String, Object>> ratings = (List<Map<String, Object>>) res.get("ratings");
		assertEquals("/api/v1/media/post/abc123def456.jpg", ratings.get(0).get("photoUrl"));

		// Updating without photoUrl keeps the photo.
		res = shops.rateShop(fan, shop, new ShopService.RateShopRequest(4, "Still good", true, null));
		ratings = (List<Map<String, Object>>) res.get("ratings");
		assertEquals("/api/v1/media/post/abc123def456.jpg", ratings.get(0).get("photoUrl"));

		// Supabase https URL is fine.
		res = shops.rateShop(fan, shop, new ShopService.RateShopRequest(4, "Photo", true,
				"https://example.supabase.co/storage/v1/object/public/media/review.jpg"));
		ratings = (List<Map<String, Object>>) res.get("ratings");
		assertEquals("https://example.supabase.co/storage/v1/object/public/media/review.jpg", ratings.get(0).get("photoUrl"));

		// Blank removes it.
		res = shops.rateShop(fan, shop, new ShopService.RateShopRequest(4, "No photo", true, ""));
		ratings = (List<Map<String, Object>>) res.get("ratings");
		assertNull(ratings.get(0).get("photoUrl"));

		assertThrows(ApiException.class, () -> shops.rateShop(fan, shop,
				new ShopService.RateShopRequest(3, "bad", false, "javascript:alert(1)")));
		assertThrows(ApiException.class, () -> shops.rateShop(fan, shop,
				new ShopService.RateShopRequest(3, "bad", false, "http://insecure.example.com/a.jpg")));
		assertThrows(ApiException.class, () -> shops.rateShop(fan, shop,
				new ShopService.RateShopRequest(3, "bad", false, "data:image/png;base64,AAAA")));

		List<Map<String, Object>> detailRatings = (List<Map<String, Object>>) shops.getShopBySlug(slugOf(shop), null).get("ratings");
		assertTrue(detailRatings.get(0).containsKey("photoUrl"));
	}
}
