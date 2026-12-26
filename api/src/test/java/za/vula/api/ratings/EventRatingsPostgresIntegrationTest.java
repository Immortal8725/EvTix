package za.vula.api.ratings;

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
import za.vula.api.domain.Event;
import za.vula.api.rsvp.RsvpService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.GrowthService;

/**
 * Event ratings &amp; reviews, organiser rating badges and public RSVP gathering (church) ratings against a real
 * Postgres migrated by Flyway through V84 (V83 is reserved for the parallel GPS / Google Maps branch).
 * Needs VULA_TEST_DB_URL. Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class EventRatingsPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired EventRatingService ratings;
	@Autowired CatalogService catalog;
	@Autowired GrowthService growth;
	@Autowired RsvpService rsvp;

	record Owned(UUID eventId, String slug, UUID organizerId, String organizerSlug, UUID ownerUserId) {}

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "06" + digits.substring(0, 8)).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "rt" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	Owned newEvent(UUID organizerId, UUID ownerUserId, String organizerSlug) {
		UUID event = UUID.randomUUID();
		String slug = "rating-event-" + event.toString().substring(0, 8);
		db.update("""
				INSERT INTO events (id, organizer_id, title, slug, description, category, start_date_time, end_date_time,
				                    venue_name, venue_address, city, status, total_capacity)
				VALUES (:id, :o, 'Ratings Night', :s, 'Desc', 'music', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days',
				        'Venue', 'Address', 'Pretoria', 'published', 100)
				""", new MapSqlParameterSource("id", event).addValue("o", organizerId).addValue("s", slug));
		return new Owned(event, slug, organizerId, organizerSlug, ownerUserId);
	}

	Owned newOrganiserWithEvent() {
		UUID owner = newUser("Organiser");
		UUID org = UUID.randomUUID();
		String orgSlug = "ratings-org-" + org.toString().substring(0, 8);
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email, status, slug)
				VALUES (:id, :u, 'Ratings Org', 'individual', 'Bank', '1234', 'Organiser', 'org@example.com', 'approved', :s)
				""", new MapSqlParameterSource("id", org).addValue("u", owner).addValue("s", orgSlug));
		return newEvent(org, owner, orgSlug);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> list(Map<String, Object> body) {
		return (List<Map<String, Object>>) body.get("ratings");
	}

	@Test
	void flywayAppliedV84WithBothRatingTables() {
		for (String t : List.of("event_ratings", "rsvp_gathering_ratings")) {
			Integer n = db.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_name = :t", Map.of("t", t), Integer.class);
			assertEquals(1, n, t);
		}
		Integer applied = db.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE version = '84' AND success", Map.of(), Integer.class);
		assertEquals(1, applied);
	}

	@Test
	@SuppressWarnings("unchecked")
	void createUpsertUpdateDeleteWithAggregatesAndSelfRatingRejected() {
		Owned o = newOrganiserWithEvent();
		UUID a = newUser("Anele");
		UUID b = newUser("Bongi");

		Map<String, Object> empty = ratings.eventRatings(o.eventId().toString(), a);
		assertNull(empty.get("averageRating"));
		assertEquals(0, empty.get("ratingCount"));

		Map<String, Object> r1 = ratings.rateEvent(a, o.eventId().toString(), new EventRatingService.RateRequest(5, "  Great night!  ", "/api/v1/media/abc.jpg"));
		assertEquals(5.0, r1.get("averageRating"));
		assertEquals(1, r1.get("ratingCount"));
		assertEquals("Great night!", ((Map<String, Object>) r1.get("myRating")).get("comment"));
		assertEquals("/api/v1/media/abc.jpg", ((Map<String, Object>) r1.get("myRating")).get("photoUrl"));
		assertEquals("Anele", list(r1).get(0).get("reviewerName"));

		// Upsert: same user rating again updates instead of adding a row; omitted photo keeps the old one.
		Map<String, Object> r2 = ratings.rateEvent(a, o.slug(), new EventRatingService.RateRequest(3, "Good", null));
		assertEquals(1, r2.get("ratingCount"));
		assertEquals(3.0, r2.get("averageRating"));
		assertEquals("/api/v1/media/abc.jpg", ((Map<String, Object>) r2.get("myRating")).get("photoUrl"));

		Map<String, Object> r3 = ratings.rateEvent(b, o.eventId().toString(), new EventRatingService.RateRequest(4, null, ""));
		assertEquals(2, r3.get("ratingCount"));
		assertEquals(3.5, r3.get("averageRating"));

		assertEquals(400, assertThrows(ApiException.class, () -> ratings.rateEvent(b, o.slug(), new EventRatingService.RateRequest(0, null, null))).getStatus().value());
		assertEquals(400, assertThrows(ApiException.class, () -> ratings.rateEvent(b, o.slug(), new EventRatingService.RateRequest(6, null, null))).getStatus().value());
		assertEquals(400, assertThrows(ApiException.class, () -> ratings.rateEvent(b, o.slug(), new EventRatingService.RateRequest(4, "x".repeat(501), null))).getStatus().value());
		assertThrows(ApiException.class, () -> ratings.rateEvent(b, o.slug(), new EventRatingService.RateRequest(4, null, "javascript:alert(1)")));
		assertEquals(403, assertThrows(ApiException.class, () -> ratings.rateEvent(o.ownerUserId(), o.slug(), new EventRatingService.RateRequest(5, null, null))).getStatus().value());

		Event ev = catalog.publicEvent(o.slug(), null);
		Map<String, Object> view = catalog.eventView(ev, false, null);
		assertEquals(3.5, view.get("averageRating"));
		assertEquals(2, view.get("ratingCount"));
		Map<String, Object> org = (Map<String, Object>) view.get("organizer");
		assertEquals(3.5, org.get("organiserAverageRating"));
		assertEquals(2, org.get("organiserRatingCount"));

		Owned second = newEvent(o.organizerId(), o.ownerUserId(), o.organizerSlug());
		ratings.rateEvent(a, second.slug(), new EventRatingService.RateRequest(5, null, null));
		Map<String, Object> summary = ratings.organiserRatingSummary(o.organizerSlug());
		assertEquals(4.0, summary.get("organiserAverageRating"));
		assertEquals(3, summary.get("organiserRatingCount"));
		assertEquals(2, summary.get("eventsRated"));
		Map<String, Object> profile = growth.organiserProfile(o.organizerSlug(), null);
		assertEquals(4.0, profile.get("organiserAverageRating"));
		assertEquals(3, profile.get("organiserRatingCount"));

		Map<String, Object> afterDelete = ratings.deleteMyEventRating(b, o.eventId().toString());
		assertEquals(1, afterDelete.get("ratingCount"));
		assertEquals(3.0, afterDelete.get("averageRating"));
		assertNull(afterDelete.get("myRating"));
		Map<String, Object> none = ratings.deleteMyEventRating(a, o.eventId().toString());
		assertEquals(0, none.get("ratingCount"));
		assertNull(none.get("averageRating"));
	}

	@Test
	@SuppressWarnings("unchecked")
	void publicChurchGatheringCanBeRatedButPrivatePartiesCannot() {
		String suf = UUID.randomUUID().toString().substring(0, 6);
		UUID host = newUser("Pastor");
		UUID guest = newUser("Visitor");
		UUID other = newUser("Member");

		Map<String, Object> church = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY", null, "Sunday Worship " + suf, "All welcome", null, "Church Hall", "Pretoria", null, null, "PUBLIC",
				null, null, null, null, null, "churches", null, null));
		Map<String, Object> churchG = (Map<String, Object>) church.get("gathering");
		String churchSlug = String.valueOf(churchG.get("slug"));

		Map<String, Object> party = rsvp.create(host, new RsvpService.CreateRsvpRequest(
				"PARTY", null, "Private Wedding " + suf, "", null, "Venue", "Pretoria", null, null, "INVITE_ONLY",
				null, null, null, null, null, null, null, null));
		String partySlug = String.valueOf(((Map<String, Object>) party.get("gathering")).get("slug"));

		Map<String, Object> r1 = ratings.rateGathering(guest, churchSlug, new EventRatingService.RateRequest(5, "Beautiful worship", null));
		assertEquals(5.0, r1.get("averageRating"));
		ratings.rateGathering(other, churchSlug, new EventRatingService.RateRequest(4, null, null));
		Map<String, Object> updated = ratings.rateGathering(guest, churchSlug, new EventRatingService.RateRequest(3, "Lovely", null));
		assertEquals(2, updated.get("ratingCount"));
		assertEquals(3.5, updated.get("averageRating"));

		assertEquals(403, assertThrows(ApiException.class, () -> ratings.rateGathering(host, churchSlug, new EventRatingService.RateRequest(5, null, null))).getStatus().value());
		assertEquals(403, assertThrows(ApiException.class, () -> ratings.rateGathering(guest, partySlug, new EventRatingService.RateRequest(5, null, null))).getStatus().value());
		Map<String, Object> privateRead = ratings.gatheringRatings(partySlug, guest);
		assertEquals(false, privateRead.get("rateable"));
		assertEquals(0, privateRead.get("ratingCount"));

		Map<String, Object> detail = rsvp.getBySlug(churchSlug, null, guest);
		Map<String, Object> g = (Map<String, Object>) detail.get("gathering");
		assertEquals(3.5, g.get("averageRating"));
		assertEquals(2, g.get("ratingCount"));
		assertEquals(true, g.get("rateable"));

		Map<String, Object> deleted = ratings.deleteMyGatheringRating(other, churchSlug);
		assertEquals(1, deleted.get("ratingCount"));
		assertEquals(3.0, deleted.get("averageRating"));
	}
}
