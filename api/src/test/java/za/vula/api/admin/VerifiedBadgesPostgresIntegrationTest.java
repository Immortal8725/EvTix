package za.vula.api.admin;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import za.vula.api.security.JwtService;
import za.vula.api.shop.ShopService;

/**
 * Admin-controlled Verified badges (V85) against a real Postgres migrated by Flyway V1..V85.
 * Needs VULA_TEST_DB_URL pointing at a Postgres database (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class VerifiedBadgesPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired ShopService shops;
	@Autowired JwtService jwt;
	@Autowired MockMvc mvc;

	UUID newUser(String name, String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, :r)",
				new MapSqlParameterSource("id", id).addValue("p", "08" + digits.substring(0, 8)).addValue("n", name).addValue("r", role));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "vb" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	String bearer(UUID id, String role) {
		String phone = db.queryForObject("SELECT phone FROM users WHERE id = :id", Map.of("id", id), String.class);
		return "Bearer " + jwt.accessToken(id, role, phone, Map.of());
	}

	static String tag() {
		return UUID.randomUUID().toString().substring(0, 6);
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> shopOf(Map<String, Object> res) {
		return res.get("shop") instanceof Map ? (Map<String, Object>) res.get("shop") : res;
	}

	UUID newShop(UUID owner, String name, String sector) {
		ShopService.UpsertShopRequest req = new ShopService.UpsertShopRequest(name, null, "churches".equals(sector) ? "SERVICES" : "FOOD_MENU",
				"Local listing", null, null, "Pretoria", "Pretoria", null, true, null, null, null, null, null, null, sector, null,
				null, null, null, null);
		return UUID.fromString(String.valueOf(shopOf(shops.createShop(owner, req)).get("id")));
	}

	UUID newOrganizer(UUID owner, String name) {
		UUID org = UUID.randomUUID();
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email, status)
				VALUES (:id, :u, :n, 'individual', 'Bank', '1234', 'Organiser', 'vb@example.com', 'approved')
				""", new MapSqlParameterSource("id", org).addValue("u", owner).addValue("n", name));
		return org;
	}

	Boolean shopVerified(UUID id) {
		return db.queryForObject("SELECT is_verified FROM shops WHERE id = :id", Map.of("id", id), Boolean.class);
	}

	Boolean orgVerified(UUID id) {
		return db.queryForObject("SELECT is_verified FROM organizers WHERE id = :id", Map.of("id", id), Boolean.class);
	}

	@Test
	void flywayReachedV85AndBadgeColumnsExist() {
		Integer v85 = db.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success AND version = '85'", Map.of(), Integer.class);
		assertEquals(1, v85);
		Integer cols = db.queryForObject("""
				SELECT COUNT(*) FROM information_schema.columns
				WHERE (table_name = 'shops' AND column_name IN ('is_verified', 'verified_at'))
				   OR (table_name = 'organizers' AND column_name IN ('is_verified', 'verified_at'))
				""", Map.of(), Integer.class);
		assertEquals(4, cols);
	}

	@Test
	void newShopsAndOrganisersStartUnverified() {
		UUID owner = newUser("VB Owner", "buyer");
		UUID shop = newShop(owner, "VB New Lounge " + tag(), "restaurants");
		assertEquals(Boolean.FALSE, shopVerified(shop));
		String slug = db.queryForObject("SELECT slug FROM shops WHERE id = :id", Map.of("id", shop), String.class);
		assertEquals(Boolean.FALSE, shopOf(shops.getShopBySlug(slug, null)).get("isVerified"));
		UUID org = newOrganizer(newUser("VB Org Owner", "organizer"), "VB Org " + tag());
		assertEquals(Boolean.FALSE, orgVerified(org));
	}

	@Test
	void adminCanVerifyAndUnverifyShopAndPublicResponseShowsIt() throws Exception {
		UUID admin = newUser("VB Admin", "admin");
		UUID owner = newUser("VB Church Owner", "buyer");
		UUID shop = newShop(owner, "VB Church " + tag(), "churches");
		String slug = db.queryForObject("SELECT slug FROM shops WHERE id = :id", Map.of("id", shop), String.class);

		mvc.perform(patch("/api/v1/admin/shops/" + shop + "/verify").header("Authorization", bearer(admin, "admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
				.andExpect(status().isOk());
		Map<String, Object> pub = shopOf(shops.getShopBySlug(slug, null));
		assertEquals(Boolean.TRUE, pub.get("isVerified"));
		assertNotNull(pub.get("verifiedAt"));
		assertTrue(shops.browseShops(null, null, null, null, null, false, null).stream()
				.anyMatch(r -> shop.toString().equals(String.valueOf(r.get("id"))) && Boolean.TRUE.equals(r.get("isVerified"))));

		mvc.perform(patch("/api/v1/admin/shops/" + shop + "/verify").header("Authorization", bearer(admin, "admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": false}"))
				.andExpect(status().isOk());
		Map<String, Object> after = shopOf(shops.getShopBySlug(slug, null));
		assertEquals(Boolean.FALSE, after.get("isVerified"));
		assertNull(after.get("verifiedAt"));
	}

	@Test
	void adminCanVerifyAndUnverifyOrganiser() throws Exception {
		UUID admin = newUser("VB Super", "super_admin");
		UUID org = newOrganizer(newUser("VB Organiser", "organizer"), "VB Events " + tag());
		mvc.perform(patch("/api/v1/admin/organizers/" + org + "/verify").header("Authorization", bearer(admin, "super_admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
				.andExpect(status().isOk());
		assertEquals(Boolean.TRUE, orgVerified(org));
		mvc.perform(get("/api/v1/admin/verified").header("Authorization", bearer(admin, "super_admin")))
				.andExpect(status().isOk());
		mvc.perform(patch("/api/v1/admin/organizers/" + org + "/verify").header("Authorization", bearer(admin, "super_admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": false}"))
				.andExpect(status().isOk());
		assertEquals(Boolean.FALSE, orgVerified(org));
	}

	@Test
	void nonAdminsAreRejectedWith403AndNothingChanges() throws Exception {
		UUID owner = newUser("VB Buyer", "buyer");
		UUID organiser = newUser("VB Organiser User", "organizer");
		UUID shop = newShop(owner, "VB Guard Shop " + tag(), "shops");
		UUID org = newOrganizer(organiser, "VB Guard Org " + tag());

		for (String[] who : new String[][] { { owner.toString(), "buyer" }, { organiser.toString(), "organizer" } }) {
			String auth = bearer(UUID.fromString(who[0]), who[1]);
			mvc.perform(patch("/api/v1/admin/shops/" + shop + "/verify").header("Authorization", auth)
							.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
					.andExpect(status().isForbidden());
			mvc.perform(patch("/api/v1/admin/organizers/" + org + "/verify").header("Authorization", auth)
							.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
					.andExpect(status().isForbidden());
			mvc.perform(get("/api/v1/admin/verified").header("Authorization", auth))
					.andExpect(status().isForbidden());
		}
		int anon = mvc.perform(patch("/api/v1/admin/shops/" + shop + "/verify")
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
				.andReturn().getResponse().getStatus();
		assertTrue(anon == 401 || anon == 403, "anonymous status " + anon);

		assertEquals(Boolean.FALSE, shopVerified(shop));
		assertEquals(Boolean.FALSE, orgVerified(org));
	}

	@Test
	void missingVerifiedFlagIsRejected() throws Exception {
		UUID admin = newUser("VB Admin Two", "admin");
		UUID shop = newShop(newUser("VB Owner Two", "buyer"), "VB Body Shop " + tag(), "services");
		mvc.perform(patch("/api/v1/admin/shops/" + shop + "/verify").header("Authorization", bearer(admin, "admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest());
		mvc.perform(patch("/api/v1/admin/shops/" + UUID.randomUUID() + "/verify").header("Authorization", bearer(admin, "admin"))
						.contentType(MediaType.APPLICATION_JSON).content("{\"verified\": true}"))
				.andExpect(status().isNotFound());
	}
}
