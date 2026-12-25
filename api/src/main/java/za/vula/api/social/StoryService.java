package za.vula.api.social;

import com.fasterxml.jackson.databind.JsonNode;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.organizer.tier.OrganizerTierRules;
import za.vula.api.organizer.tier.OrganizerTierRules.Tier;
import za.vula.api.organizer.tier.OrganizerTierService;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.EngagementNotificationService;

/**
 * Server-backed 24-hour Stories and Premier Promoter (Tier 3, R899/mo) Recurring Stories.
 * Tier checks always read the owner's subscription from the database; client-supplied tier flags are ignored.
 */
@Service
public class StoryService {
	static final String TIER3_ONLY = "Recurring Stories are exclusive to Premier Promoter (Tier 3, R899/mo) organisers.";
	private static final UUID NOBODY = new UUID(0L, 0L);

	private final NamedParameterJdbcTemplate db;
	private final OrganizerTierService tiers;
	private final EngagementNotificationService engagementNotifications;

	public StoryService(NamedParameterJdbcTemplate db, OrganizerTierService tiers,
			EngagementNotificationService engagementNotifications) {
		this.db = db;
		this.tiers = tiers;
		this.engagementNotifications = engagementNotifications;
	}

	public record CreateStoryRequest(
			String imageUrl,
			String caption,
			String backgroundStyle,
			UUID linkedEventId,
			String recurrenceRule,
			JsonNode recurrenceDays) {}

	public record RecurrenceRequest(Boolean recurrenceActive, String recurrenceRule, JsonNode recurrenceDays) {}

	public record ReactRequest(String emoji) {}

	public record ReplyRequest(String body) {}

	private static final String SELECT_STORIES = """
			SELECT s.id, s.user_id, s.image_url, s.caption, s.background_style, s.linked_event_id,
			       s.recurrence_rule, s.recurrence_days, s.recurrence_active,
			       s.expires_at, s.last_published_at, s.created_at,
			       u.role AS owner_role, u.first_name, u.last_name,
			       up.handle, up.display_name, up.avatar_url,
			       os.tier AS sub_tier, os.status AS sub_status, os.expires_at AS sub_expires_at,
			       ev.title AS event_title, ev.slug AS event_slug,
			       (SELECT COUNT(*) FROM story_reactions r WHERE r.story_id = s.id) AS reaction_count,
			       (SELECT COUNT(*) FROM story_replies rp WHERE rp.story_id = s.id) AS reply_count,
			       (SELECT COUNT(*) FROM story_views v WHERE v.story_id = s.id) AS view_count,
			       (SELECT r2.emoji FROM story_reactions r2 WHERE r2.story_id = s.id AND r2.user_id = :viewer) AS my_reaction
			FROM user_stories s
			JOIN users u ON u.id = s.user_id
			LEFT JOIN user_profiles up ON up.user_id = s.user_id
			LEFT JOIN organizer_subscriptions os ON os.user_id = s.user_id
			LEFT JOIN events ev ON ev.id = s.linked_event_id
			""";

	private static List<String> daysFrom(JsonNode node) {
		if (node == null || node.isNull()) {
			return List.of();
		}
		List<String> out = new ArrayList<>();
		if (node.isArray()) {
			for (JsonNode n : node) {
				if (n != null && !n.isNull()) {
					out.add(n.asText());
				}
			}
		} else {
			for (String part : node.asText("").split("[,\\s]+")) {
				if (!part.isBlank()) {
					out.add(part);
				}
			}
		}
		return out;
	}

	private static OffsetDateTime odt(Object v) {
		if (v == null) {
			return null;
		}
		if (v instanceof OffsetDateTime o) {
			return o;
		}
		if (v instanceof Timestamp t) {
			return t.toInstant().atOffset(ZoneOffset.UTC);
		}
		if (v instanceof Instant i) {
			return i.atOffset(ZoneOffset.UTC);
		}
		return null;
	}

	private static String iso(Object v) {
		OffsetDateTime o = odt(v);
		return o == null ? null : o.toInstant().toString();
	}

	private static UUID uuid(Object v) {
		if (v == null) {
			return null;
		}
		return v instanceof UUID u ? u : UUID.fromString(v.toString());
	}

	private static boolean ownerIsAdmin(Map<String, Object> row) {
		return AccessPolicy.isAdmin((String) row.get("owner_role"));
	}

	private static Tier ownerTier(Map<String, Object> row) {
		return OrganizerTierRules.effectiveTier(
				(String) row.get("sub_tier"),
				(String) row.get("sub_status"),
				odt(row.get("sub_expires_at")),
				OffsetDateTime.now());
	}

	/** Owner may run recurring stories when their effective tier is TIER_3, or they are an admin. */
	private static boolean ownerMayRecur(Map<String, Object> row) {
		return ownerIsAdmin(row) || ownerTier(row).isAtLeast(Tier.TIER_3);
	}

	private boolean callerMayRecur(AuthUser user) {
		return user.isAdmin() || tiers.getEffectiveTier(user.id()).isAtLeast(Tier.TIER_3);
	}

	private static AuthUser requireMember() {
		AuthUser user = AuthUser.current();
		if (user.isStaff() || user.staffId() != null) {
			throw ApiException.forbidden("Sign in with your own account to use stories.");
		}
		return user;
	}

	private Map<String, Object> toDto(Map<String, Object> row, UUID viewer) {
		Map<String, Object> m = new LinkedHashMap<>();
		UUID owner = uuid(row.get("user_id"));
		String rule = String.valueOf(row.get("recurrence_rule"));
		boolean recurring = StoryRules.isRecurring(rule);
		Tier tier = ownerTier(row);
		String handle = (String) row.get("handle");
		String display = (String) row.get("display_name");
		if (display == null || display.isBlank()) {
			String fn = row.get("first_name") == null ? "" : String.valueOf(row.get("first_name")).trim();
			String ln = row.get("last_name") == null ? "" : String.valueOf(row.get("last_name")).trim();
			display = (fn + " " + ln).trim();
			if (display.isEmpty()) {
				display = "Azantix member";
			}
		}
		m.put("id", uuid(row.get("id")).toString());
		m.put("userId", owner.toString());
		m.put("imageUrl", row.get("image_url"));
		m.put("caption", row.get("caption"));
		m.put("backgroundStyle", row.get("background_style"));
		m.put("linkedEventId", row.get("linked_event_id") == null ? null : uuid(row.get("linked_event_id")).toString());
		if (row.get("linked_event_id") != null && row.get("event_slug") != null) {
			Map<String, Object> ev = new LinkedHashMap<>();
			ev.put("id", uuid(row.get("linked_event_id")).toString());
			ev.put("title", row.get("event_title"));
			ev.put("slug", row.get("event_slug"));
			m.put("linkedEvent", ev);
		} else {
			m.put("linkedEvent", null);
		}
		m.put("handle", handle);
		m.put("displayName", display);
		m.put("avatarUrl", row.get("avatar_url"));
		m.put("tier", tier.name());
		m.put("tierEmblem", ownerIsAdmin(row) && tier == Tier.FREE ? Tier.TIER_3.emblem().name() : tier.emblem().name());
		m.put("isRecurring", recurring);
		m.put("recurrenceRule", rule);
		m.put("recurrenceDays", row.get("recurrence_days"));
		m.put("recurrenceActive", Boolean.TRUE.equals(row.get("recurrence_active")));
		m.put("expiresAt", iso(row.get("expires_at")));
		m.put("lastPublishedAt", iso(row.get("last_published_at")));
		m.put("createdAt", iso(row.get("created_at")));
		m.put("reactionCount", ((Number) row.get("reaction_count")).longValue());
		m.put("replyCount", ((Number) row.get("reply_count")).longValue());
		m.put("viewCount", ((Number) row.get("view_count")).longValue());
		m.put("myReaction", row.get("my_reaction"));
		m.put("isOwner", viewer != null && viewer.equals(owner));
		return m;
	}

	private Map<UUID, Map<String, Integer>> reactionCountsFor(List<UUID> ids) {
		Map<UUID, Map<String, Integer>> out = new LinkedHashMap<>();
		if (ids.isEmpty()) {
			return out;
		}
		db.query(
				"SELECT story_id, emoji, COUNT(*) AS n FROM story_reactions WHERE story_id IN (:ids) GROUP BY story_id, emoji",
				new MapSqlParameterSource("ids", ids),
				rs -> {
					UUID sid = rs.getObject("story_id", UUID.class);
					out.computeIfAbsent(sid, k -> new LinkedHashMap<>()).put(rs.getString("emoji"), rs.getInt("n"));
				});
		return out;
	}

	private List<Map<String, Object>> withReactionCounts(List<Map<String, Object>> rows, List<Map<String, Object>> dtos) {
		List<UUID> ids = new ArrayList<>();
		for (Map<String, Object> row : rows) {
			ids.add(uuid(row.get("id")));
		}
		Map<UUID, Map<String, Integer>> counts = reactionCountsFor(ids);
		for (int i = 0; i < dtos.size(); i++) {
			Map<String, Integer> c = new LinkedHashMap<>();
			for (String e : List.of("HEART", "FIRE", "CLAP", "LAUGH", "HYPE")) {
				c.put(e, 0);
			}
			c.putAll(counts.getOrDefault(ids.get(i), Map.of()));
			dtos.get(i).put("reactionCounts", c);
		}
		return dtos;
	}

	/** Public Home strip feed: live 24h stories plus Tier 3 recurring stories scheduled for today (SAST). */
	public Map<String, Object> feed(AuthUser viewer) {
		UUID viewerId = viewer == null ? null : viewer.id();
		List<Map<String, Object>> rows = db.queryForList(
				SELECT_STORIES + """
				WHERE s.deleted_at IS NULL
				  AND (
				    (s.recurrence_rule = 'NONE' AND s.expires_at > NOW())
				    OR (s.recurrence_rule <> 'NONE' AND s.recurrence_active = TRUE)
				  )
				ORDER BY s.last_published_at DESC, s.created_at DESC
				LIMIT 300
				""",
				new MapSqlParameterSource("viewer", viewerId == null ? NOBODY : viewerId));
		ZonedDateTime nowSast = ZonedDateTime.now(StoryRules.SAST);
		List<Map<String, Object>> kept = new ArrayList<>();
		List<Map<String, Object>> dtos = new ArrayList<>();
		for (Map<String, Object> row : rows) {
			String rule = String.valueOf(row.get("recurrence_rule"));
			if (StoryRules.isRecurring(rule)) {
				if (!ownerMayRecur(row)) {
					continue;
				}
				if (!StoryRules.isRecurringActiveOn(rule, (String) row.get("recurrence_days"), nowSast)) {
					continue;
				}
			}
			kept.add(row);
			dtos.add(toDto(row, viewerId));
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("stories", withReactionCounts(kept, dtos));
		return out;
	}

	/** The caller's own live 24h stories and all recurring stories (including paused or off-day ones). */
	public Map<String, Object> mine(AuthUser user) {
		List<Map<String, Object>> rows = db.queryForList(
				SELECT_STORIES + """
				WHERE s.deleted_at IS NULL
				  AND s.user_id = :uid
				  AND (s.recurrence_rule <> 'NONE' OR s.expires_at > NOW())
				ORDER BY s.created_at DESC
				LIMIT 100
				""",
				new MapSqlParameterSource("viewer", user.id()).addValue("uid", user.id()));
		List<Map<String, Object>> dtos = new ArrayList<>();
		for (Map<String, Object> row : rows) {
			Map<String, Object> dto = toDto(row, user.id());
			dto.put("ownerStillTier3", ownerMayRecur(row));
			dtos.add(dto);
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("stories", withReactionCounts(rows, dtos));
		out.put("canUseRecurringStories", callerMayRecur(user));
		out.put("tier", tiers.getEffectiveTier(user.id()).name());
		return out;
	}

	private Map<String, Object> loadRow(UUID storyId, UUID viewer) {
		List<Map<String, Object>> rows = db.queryForList(
				SELECT_STORIES + " WHERE s.id = :id AND s.deleted_at IS NULL",
				new MapSqlParameterSource("viewer", viewer == null ? NOBODY : viewer).addValue("id", storyId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Story not found.");
		}
		return rows.get(0);
	}

	private Map<String, Object> one(UUID storyId, UUID viewer) {
		Map<String, Object> row = loadRow(storyId, viewer);
		List<Map<String, Object>> dtos = new ArrayList<>();
		dtos.add(toDto(row, viewer));
		return withReactionCounts(List.of(row), dtos).get(0);
	}

	/** Visible to viewers: a live 24h story, or an active recurring story whose owner still holds Tier 3. */
	private boolean visibleToOthers(Map<String, Object> row) {
		String rule = String.valueOf(row.get("recurrence_rule"));
		if (!StoryRules.isRecurring(rule)) {
			OffsetDateTime exp = odt(row.get("expires_at"));
			return exp != null && exp.isAfter(OffsetDateTime.now());
		}
		return Boolean.TRUE.equals(row.get("recurrence_active")) && ownerMayRecur(row);
	}

	private Map<String, Object> requireInteractable(UUID storyId, AuthUser user) {
		Map<String, Object> row = loadRow(storyId, user.id());
		boolean owner = user.id().equals(uuid(row.get("user_id")));
		if (!owner && !user.isAdmin() && !visibleToOthers(row)) {
			throw ApiException.notFound("Story not found.");
		}
		return row;
	}

	@Transactional
	public Map<String, Object> create(AuthUser user, CreateStoryRequest req) {
		if (req == null) {
			throw ApiException.bad("Add a photo or write a caption for your story.");
		}
		StoryRules.Content content = StoryRules.validateContent(req.imageUrl(), req.caption());
		String rule = StoryRules.validateRecurrenceRule(req.recurrenceRule());
		String days = StoryRules.validateRecurrenceDays(rule, daysFrom(req.recurrenceDays()));
		boolean recurring = StoryRules.isRecurring(rule);
		if (recurring && !callerMayRecur(user)) {
			throw ApiException.forbidden(TIER3_ONLY);
		}
		String background = StoryRules.cleanBackground(req.backgroundStyle(), content.imageUrl() != null);
		if (req.linkedEventId() != null) {
			Boolean exists = db.queryForObject(
					"SELECT EXISTS (SELECT 1 FROM events WHERE id = :e)",
					Map.of("e", req.linkedEventId()),
					Boolean.class);
			if (!Boolean.TRUE.equals(exists)) {
				throw ApiException.bad("That linked event could not be found.");
			}
		}
		UUID id = UUID.randomUUID();
		OffsetDateTime now = OffsetDateTime.now();
		OffsetDateTime expires = recurring ? now.plusYears(100) : now.plusHours(24);
		db.update("""
				INSERT INTO user_stories
				  (id, user_id, image_url, caption, background_style, linked_event_id,
				   recurrence_rule, recurrence_days, recurrence_active, expires_at, last_published_at, created_at)
				VALUES
				  (:id, :uid, :img, :cap, :bg, :ev, :rule, :days, :active, :exp, :now, :now)
				""",
				new MapSqlParameterSource()
						.addValue("id", id)
						.addValue("uid", user.id())
						.addValue("img", content.imageUrl())
						.addValue("cap", content.caption())
						.addValue("bg", background)
						.addValue("ev", req.linkedEventId())
						.addValue("rule", rule)
						.addValue("days", days)
						.addValue("active", recurring)
						.addValue("exp", expires)
						.addValue("now", now));
		return one(id, user.id());
	}

	@Transactional
	public Map<String, Object> updateRecurrence(AuthUser user, UUID storyId, RecurrenceRequest req) {
		Map<String, Object> row = loadRow(storyId, user.id());
		if (!user.id().equals(uuid(row.get("user_id")))) {
			throw ApiException.forbidden("Only the story owner can change its repeat schedule.");
		}
		String currentRule = String.valueOf(row.get("recurrence_rule"));
		if (!StoryRules.isRecurring(currentRule)) {
			throw ApiException.bad("Only recurring stories have a repeat schedule.");
		}
		String rule = req != null && req.recurrenceRule() != null
				? StoryRules.validateRecurrenceRule(req.recurrenceRule())
				: currentRule;
		if (!StoryRules.isRecurring(rule)) {
			throw ApiException.bad("Repeat must be DAILY or WEEKLY. Pause the story instead.");
		}
		String days;
		if (req != null && req.recurrenceDays() != null && !req.recurrenceDays().isNull()) {
			days = StoryRules.validateRecurrenceDays(rule, daysFrom(req.recurrenceDays()));
		} else {
			days = StoryRules.validateRecurrenceDays(rule, (String) row.get("recurrence_days"));
		}
		boolean active = req != null && req.recurrenceActive() != null
				? req.recurrenceActive()
				: Boolean.TRUE.equals(row.get("recurrence_active"));
		// Pausing is always allowed; resuming or changing the schedule while active needs Tier 3.
		if (active && !callerMayRecur(user)) {
			throw ApiException.forbidden(TIER3_ONLY);
		}
		db.update("""
				UPDATE user_stories
				SET recurrence_rule = :rule, recurrence_days = :days, recurrence_active = :active,
				    last_published_at = CASE WHEN :active AND NOT recurrence_active THEN NOW() ELSE last_published_at END
				WHERE id = :id
				""",
				new MapSqlParameterSource("id", storyId)
						.addValue("rule", rule)
						.addValue("days", days)
						.addValue("active", active));
		return one(storyId, user.id());
	}

	@Transactional
	public Map<String, Object> delete(AuthUser user, UUID storyId) {
		Map<String, Object> row = loadRow(storyId, user.id());
		if (!user.id().equals(uuid(row.get("user_id"))) && !user.isAdmin()) {
			throw ApiException.forbidden("Only the story owner can delete this story.");
		}
		db.update(
				"UPDATE user_stories SET deleted_at = NOW(), recurrence_active = FALSE WHERE id = :id AND deleted_at IS NULL",
				Map.of("id", storyId));
		return Map.of("deleted", true, "id", storyId.toString());
	}

	@Transactional
	public Map<String, Object> view(AuthUser user, UUID storyId) {
		requireInteractable(storyId, user);
		db.update(
				"INSERT INTO story_views (story_id, user_id) VALUES (:s, :u) ON CONFLICT (story_id, user_id) DO NOTHING",
				Map.of("s", storyId, "u", user.id()));
		Long n = db.queryForObject("SELECT COUNT(*) FROM story_views WHERE story_id = :s", Map.of("s", storyId), Long.class);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("storyId", storyId.toString());
		out.put("viewCount", n == null ? 0 : n);
		return out;
	}

	private Map<String, Object> reactionState(UUID storyId, UUID userId) {
		Map<String, Integer> counts = new LinkedHashMap<>();
		for (String e : List.of("HEART", "FIRE", "CLAP", "LAUGH", "HYPE")) {
			counts.put(e, 0);
		}
		db.query(
				"SELECT emoji, COUNT(*) AS n FROM story_reactions WHERE story_id = :s GROUP BY emoji",
				Map.of("s", storyId),
				rs -> {
					counts.put(rs.getString("emoji"), rs.getInt("n"));
				});
		List<String> mine = db.query(
				"SELECT emoji FROM story_reactions WHERE story_id = :s AND user_id = :u",
				Map.of("s", storyId, "u", userId),
				(rs, i) -> rs.getString("emoji"));
		int total = 0;
		for (int v : counts.values()) {
			total += v;
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("storyId", storyId.toString());
		out.put("reactionCounts", counts);
		out.put("reactionCount", total);
		out.put("myReaction", mine.isEmpty() ? null : mine.get(0));
		return out;
	}

	/** Adds, switches, or removes (same emoji again) the caller's reaction. */
	@Transactional
	public Map<String, Object> react(AuthUser user, UUID storyId, String rawEmoji) {
		String emoji = StoryRules.validateEmoji(rawEmoji);
		requireInteractable(storyId, user);
		List<String> current = db.query(
				"SELECT emoji FROM story_reactions WHERE story_id = :s AND user_id = :u",
				Map.of("s", storyId, "u", user.id()),
				(rs, i) -> rs.getString("emoji"));
		if (!current.isEmpty() && emoji.equals(current.get(0))) {
			db.update("DELETE FROM story_reactions WHERE story_id = :s AND user_id = :u",
					Map.of("s", storyId, "u", user.id()));
		} else {
			db.update("""
					INSERT INTO story_reactions (story_id, user_id, emoji) VALUES (:s, :u, :e)
					ON CONFLICT (story_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = NOW()
					""",
					new MapSqlParameterSource("s", storyId).addValue("u", user.id()).addValue("e", emoji));
			engagementNotifications.storyReaction(storyId, user.id(), emoji);
		}
		return reactionState(storyId, user.id());
	}

	public Map<String, Object> replies(AuthUser user, UUID storyId) {
		Map<String, Object> row = requireInteractable(storyId, user);
		UUID owner = uuid(row.get("user_id"));
		boolean ownerOrAdmin = user.id().equals(owner) || user.isAdmin();
		// Replies are private to the story owner (and admins); everyone else only sees their own replies.
		List<Map<String, Object>> list = db.query("""
				SELECT rp.id, rp.user_id, rp.body, rp.created_at,
				       up.handle, up.display_name, up.avatar_url
				FROM story_replies rp
				LEFT JOIN user_profiles up ON up.user_id = rp.user_id
				WHERE rp.story_id = :s
				  AND (:all OR rp.user_id = :u)
				ORDER BY rp.created_at ASC
				LIMIT 200
				""",
				new MapSqlParameterSource("s", storyId).addValue("all", ownerOrAdmin).addValue("u", user.id()),
				(rs, i) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class).toString());
					m.put("userId", rs.getObject("user_id", UUID.class).toString());
					m.put("body", rs.getString("body"));
					m.put("createdAt", iso(rs.getObject("created_at")));
					m.put("handle", rs.getString("handle"));
					m.put("displayName", rs.getString("display_name"));
					m.put("avatarUrl", rs.getString("avatar_url"));
					return m;
				});
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("storyId", storyId.toString());
		out.put("replies", list);
		return out;
	}

	@Transactional
	public Map<String, Object> reply(AuthUser user, UUID storyId, String rawBody) {
		String body = StoryRules.validateReply(rawBody);
		requireInteractable(storyId, user);
		UUID id = UUID.randomUUID();
		db.update(
				"INSERT INTO story_replies (id, story_id, user_id, body) VALUES (:id, :s, :u, :b)",
				new MapSqlParameterSource("id", id).addValue("s", storyId).addValue("u", user.id()).addValue("b", body));
		engagementNotifications.storyReply(storyId, user.id(), id, body);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("id", id.toString());
		out.put("storyId", storyId.toString());
		out.put("userId", user.id().toString());
		out.put("body", body);
		out.put("createdAt", Instant.now().toString());
		return out;
	}

	static AuthUser member() {
		return requireMember();
	}
}
