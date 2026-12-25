package za.vula.api.service;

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
import za.vula.api.engagement.EventEngagementService;
import za.vula.api.security.AuthUser;
import za.vula.api.shop.PostEngagementService;
import za.vula.api.shop.SocialPostService;
import za.vula.api.social.StoryService;

/**
 * Engagement notifications against a real Postgres migrated by Flyway (through V78).
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55439/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class EngagementNotificationPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired PostEngagementService postEngagement;
	@Autowired SocialPostService posts;
	@Autowired EventEngagementService events;
	@Autowired StoryService stories;
	@Autowired EngagementNotificationService engagementNotifications;

	static AuthUser member(UUID id) {
		return new AuthUser(id, "buyer", null, null, null, null);
	}

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits()) % 100000000L);
		String phone = "06" + "0".repeat(8 - digits.length()) + digits;
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", phone).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "u" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	UUID newPost(UUID author) {
		Map<String, Object> post = posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "Post by owner " + UUID.randomUUID(), null, "Pretoria", null, null, null, null, null));
		return UUID.fromString(String.valueOf(post.get("id")));
	}

	record OwnedEvent(UUID eventId, UUID owner, String slug) {}

	OwnedEvent newEvent() {
		UUID owner = newUser("Organiser");
		UUID org = UUID.randomUUID();
		db.update("""
				INSERT INTO organizers (id, user_id, business_name, business_type, bank_name, bank_account_last4, bank_account_holder, contact_email)
				VALUES (:id, :u, 'Notif Org', 'individual', 'Bank', '1234', 'Organiser', 'org@example.com')
				""", new MapSqlParameterSource("id", org).addValue("u", owner));
		UUID event = UUID.randomUUID();
		String slug = "notif-event-" + event.toString().substring(0, 8);
		db.update("""
				INSERT INTO events (id, organizer_id, title, slug, description, category, start_date_time, end_date_time,
				                    venue_name, venue_address, city, status, total_capacity)
				VALUES (:id, :o, 'Rooftop Night', :s, 'Desc', 'music', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days',
				        'Venue', 'Address', 'Pretoria', 'published', 100)
				""", new MapSqlParameterSource("id", event).addValue("o", org).addValue("s", slug));
		return new OwnedEvent(event, owner, slug);
	}

	UUID newStory(UUID owner) {
		Map<String, Object> s = stories.create(member(owner),
				new StoryService.CreateStoryRequest(null, "Story caption", "gold", null, null, null));
		return UUID.fromString((String) s.get("id"));
	}

	List<Map<String, Object>> notes(UUID user) {
		return db.queryForList("""
				SELECT template, body, link, read_at FROM notification_logs
				WHERE user_id = :u AND template LIKE 'engage_%' ORDER BY sent_at
				""", Map.of("u", user));
	}

	List<String> templates(UUID user) {
		return notes(user).stream().map(n -> (String) n.get("template")).toList();
	}

	@Test
	void postLikeAndCommentNotifyOwnerButNotSelf() {
		UUID owner = newUser("Owner");
		UUID fan = newUser("Fan");
		UUID post = newPost(owner);

		postEngagement.react(fan, post, "HEART");
		assertEquals(List.of(EngagementNotificationService.POST_REACTION), templates(owner));
		Map<String, Object> n = notes(owner).get(0);
		assertTrue(((String) n.get("body")).startsWith("Fan (@"), (String) n.get("body"));
		assertTrue(((String) n.get("body")).contains("liked your post"));
		assertEquals("/posts?post=" + post, n.get("link"));
		assertNull(n.get("read_at"), "new engagement notifications start unread");
		assertEquals(1, engagementNotifications.unreadCount(owner));

		// Unlike then like again: no toggle-off notification and no duplicate from the rapid re-like.
		postEngagement.react(fan, post, "HEART");
		postEngagement.react(fan, post, "HEART");
		assertEquals(1, notes(owner).size());

		postEngagement.addComment(member(fan), post, "See you there!");
		assertEquals(List.of(EngagementNotificationService.POST_REACTION, EngagementNotificationService.POST_COMMENT),
				templates(owner));
		assertTrue(((String) notes(owner).get(1).get("body")).contains("commented on your post: “See you there!”"));

		// Self actions never notify.
		postEngagement.react(owner, post, "FIRE");
		postEngagement.addComment(member(owner), post, "Thanks!");
		assertEquals(2, notes(owner).size());
		// The owner replied in the thread, so the earlier commenter (fan) hears about it as a participant.
		assertEquals(List.of(EngagementNotificationService.POST_THREAD_COMMENT), templates(fan));
	}

	@Test
	void postCommentNotifiesPreviousLikersAndCommentersOnce() {
		UUID owner = newUser("Owner");
		UUID b = newUser("Bee");
		UUID c = newUser("Cee");
		UUID d = newUser("Dee");
		UUID e = newUser("Ee");
		UUID post = newPost(owner);

		postEngagement.react(b, post, "HEART");
		postEngagement.addComment(member(c), post, "First!");
		// Owner notified of B's like and C's comment; B (liker) told about C's comment; C not notified.
		assertEquals(List.of(EngagementNotificationService.POST_REACTION, EngagementNotificationService.POST_COMMENT),
				templates(owner));
		assertEquals(List.of(EngagementNotificationService.POST_THREAD_COMMENT), templates(b));
		assertTrue(((String) notes(b).get(0).get("body")).contains("also commented on a post you liked"));
		assertTrue(notes(c).isEmpty());

		postEngagement.addComment(member(d), post, "Second");
		postEngagement.addComment(member(e), post, "Third");
		// Owner: like + 3 comments = 4, never a participant copy.
		assertEquals(4, notes(owner).size());
		assertTrue(templates(owner).stream().noneMatch(EngagementNotificationService.POST_THREAD_COMMENT::equals));
		// B liked, so gets one participant notification per later comment (C, D, E).
		assertEquals(3, notes(b).size());
		// D commented earlier, so hears about E's comment with the "commented on" wording.
		assertEquals(1, notes(d).size());
		assertTrue(((String) notes(d).get(0).get("body")).contains("also commented on a post you commented on"));
		assertTrue(((String) notes(d).get(0).get("body")).startsWith("Ee (@"));
		// E is the actor of the last comment and never notified about their own comment.
		assertTrue(notes(e).isEmpty());
	}

	@Test
	void eventLikeGoingAndCommentNotifyOrganiser() {
		OwnedEvent ev = newEvent();
		UUID fan = newUser("Fan");

		events.toggle(fan, ev.eventId(), "SAVE");
		assertTrue(notes(ev.owner()).isEmpty(), "saves are private bookmarks");

		events.toggle(fan, ev.eventId(), "LIKE");
		assertEquals(List.of(EngagementNotificationService.EVENT_LIKE), templates(ev.owner()));
		assertEquals("/events/" + ev.slug(), notes(ev.owner()).get(0).get("link"));
		assertTrue(((String) notes(ev.owner()).get(0).get("body")).contains("liked your event Rooftop Night"));

		events.toggle(fan, ev.eventId(), "LIKE"); // unlike
		assertEquals(1, notes(ev.owner()).size());
		events.toggle(fan, ev.eventId(), "LIKE"); // like again, deduped
		assertEquals(1, notes(ev.owner()).size());

		events.toggle(fan, ev.eventId(), "GOING");
		assertEquals(List.of(EngagementNotificationService.EVENT_LIKE, EngagementNotificationService.EVENT_GOING),
				templates(ev.owner()));
		assertTrue(((String) notes(ev.owner()).get(1).get("body")).contains("is going to your event Rooftop Night"));

		events.addComment(member(fan), ev.eventId(), "Can't wait");
		assertEquals(3, notes(ev.owner()).size());
		assertEquals(EngagementNotificationService.EVENT_COMMENT, templates(ev.owner()).get(2));

		// Organiser acting on their own event is never notified.
		events.toggle(ev.owner(), ev.eventId(), "LIKE");
		events.toggle(ev.owner(), ev.eventId(), "GOING");
		events.addComment(member(ev.owner()), ev.eventId(), "Welcome all");
		assertEquals(3, notes(ev.owner()).size());
	}

	@Test
	void eventCommentNotifiesPreviousLikersAndCommentersOnce() {
		OwnedEvent ev = newEvent();
		UUID b = newUser("Bee");
		UUID c = newUser("Cee");
		UUID d = newUser("Dee");
		UUID e = newUser("Ee");

		events.toggle(b, ev.eventId(), "LIKE");
		events.toggle(b, ev.eventId(), "SAVE");
		events.addComment(member(c), ev.eventId(), "First!");
		assertEquals(List.of(EngagementNotificationService.EVENT_LIKE, EngagementNotificationService.EVENT_COMMENT),
				templates(ev.owner()));
		assertEquals(List.of(EngagementNotificationService.EVENT_THREAD_COMMENT), templates(b));
		assertTrue(((String) notes(b).get(0).get("body")).contains("also commented on Rooftop Night"));
		assertEquals("/events/" + ev.slug(), notes(b).get(0).get("link"));
		assertTrue(notes(c).isEmpty());

		events.addComment(member(d), ev.eventId(), "Second");
		events.addComment(member(e), ev.eventId(), "Third");
		assertEquals(4, notes(ev.owner()).size());
		assertTrue(templates(ev.owner()).stream().noneMatch(EngagementNotificationService.EVENT_THREAD_COMMENT::equals));
		assertEquals(3, notes(b).size());
		assertEquals(1, notes(d).size());
		assertTrue(((String) notes(d).get(0).get("body")).startsWith("Ee (@"));
		assertTrue(notes(e).isEmpty());
	}

	@Test
	void storyReactionAndReplyNotifyStoryOwner() {
		UUID owner = newUser("Storyteller");
		UUID fan = newUser("Fan");
		UUID story = newStory(owner);

		stories.react(member(fan), story, "FIRE");
		assertEquals(List.of(EngagementNotificationService.STORY_REACTION), templates(owner));
		assertTrue(((String) notes(owner).get(0).get("body")).contains("reacted 🔥 to your story"));
		assertEquals("/", notes(owner).get(0).get("link"));

		stories.react(member(fan), story, "CLAP"); // switch emoji: still on, deduped
		assertEquals(1, notes(owner).size());
		stories.react(member(fan), story, "CLAP"); // unreact: no notification
		assertEquals(1, notes(owner).size());

		stories.reply(member(fan), story, "Love this");
		assertEquals(List.of(EngagementNotificationService.STORY_REACTION, EngagementNotificationService.STORY_REPLY),
				templates(owner));
		assertTrue(((String) notes(owner).get(1).get("body")).contains("replied to your story: “Love this”"));

		stories.react(member(owner), story, "HEART");
		stories.reply(member(owner), story, "Thanks");
		assertEquals(2, notes(owner).size());
		assertTrue(notes(fan).isEmpty());
	}

	@Test
	void markingReadClearsUnreadCount() {
		UUID owner = newUser("Owner");
		UUID fan = newUser("Fan");
		UUID post = newPost(owner);
		postEngagement.react(fan, post, "HEART");
		assertEquals(1, engagementNotifications.unreadCount(owner));
		assertEquals(1, engagementNotifications.markAllRead(owner));
		assertEquals(0, engagementNotifications.unreadCount(owner));
	}
}
