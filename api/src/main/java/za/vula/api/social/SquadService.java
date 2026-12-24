package za.vula.api.social;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.NotifyService;

@Service
public class SquadService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService social;
	private final UserRepo users;
	private final NotifyService notify;

	public SquadService(NamedParameterJdbcTemplate db, SocialService social, UserRepo users, NotifyService notify) {
		this.db = db;
		this.social = social;
		this.users = users;
		this.notify = notify;
	}

	public record CreateSquadRequest(String name, String description, UUID eventId) {}
	public record InviteRequest(String handle) {}
	public record RsvpRequest(String status) {}
	public record SquadMessageRequest(String body, UUID sharedEventId) {}
	public record PollOptionInput(String label, UUID eventId) {}
	public record CreatePollRequest(String question, List<PollOptionInput> options) {}
	public record VoteRequest(UUID optionId) {}

	public Map<String, Object> mySquads(UUID me) {
		social.ensureProfile(me);
		List<Map<String, Object>> squads = db.query("""
				SELECT
				  s.id,
				  s.name,
				  s.description,
				  s.invite_code,
				  s.event_id,
				  s.created_at,
				  sm.role,
				  sm.rsvp_status,
				  (SELECT count(*) FROM squad_members m WHERE m.squad_id = s.id) AS member_count,
				  (SELECT count(*) FROM squad_members m WHERE m.squad_id = s.id AND m.rsvp_status = 'GOING') AS going_count,
				  e.slug AS event_slug,
				  e.title AS event_title,
				  e.start_date_time AS event_start
				FROM squad_members sm
				JOIN squads s ON s.id = sm.squad_id
				LEFT JOIN events e ON e.id = s.event_id
				WHERE sm.user_id = :me
				ORDER BY s.updated_at DESC, s.created_at DESC
				LIMIT 50
				""",
				Map.of("me", me),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("name", rs.getString("name"));
					row.put("description", rs.getString("description"));
					row.put("inviteCode", rs.getString("invite_code"));
					row.put("role", rs.getString("role"));
					row.put("myRsvp", rs.getString("rsvp_status"));
					row.put("memberCount", rs.getLong("member_count"));
					row.put("goingCount", rs.getLong("going_count"));
					UUID evId = rs.getObject("event_id", UUID.class);
					if (evId != null) {
						Map<String, Object> ev = new LinkedHashMap<>();
						ev.put("id", evId);
						ev.put("slug", rs.getString("event_slug"));
						ev.put("title", rs.getString("event_title"));
						ev.put("startDateTime", rs.getObject("event_start", OffsetDateTime.class));
						row.put("event", ev);
					}
					return row;
				});
		return Map.of("squads", squads);
	}

	@Transactional
	public Map<String, Object> createSquad(UUID me, CreateSquadRequest req) {
		social.ensureProfile(me);
		String name = SocialPhasesRules.validateSquadName(req.name());
		String description = SocialPhasesRules.validateSquadDescription(req.description());
		String code = SocialPhasesRules.generateInviteCode();

		UUID id = db.queryForObject("""
				INSERT INTO squads (name, description, invite_code, creator_id, event_id)
				VALUES (:name, :desc, :code, :me, :evId)
				RETURNING id
				""",
				new MapSqlParameterSource("name", name)
						.addValue("desc", description)
						.addValue("code", code)
						.addValue("me", me)
						.addValue("evId", req.eventId()),
				UUID.class);

		db.update("""
				INSERT INTO squad_members (squad_id, user_id, role, rsvp_status)
				VALUES (:sid, :me, 'OWNER', 'GOING')
				""",
				Map.of("sid", id, "me", me));

		return getSquad(me, id);
	}

	public Map<String, Object> getSquad(UUID me, UUID squadId) {
		requireSquadMember(me, squadId);
		markSquadRead(me, squadId);
		Map<String, Object> s = db.queryForMap("""
				SELECT s.id, s.name, s.description, s.invite_code, s.creator_id, s.event_id, s.created_at,
				       u.referral_code AS creator_referral_code,
				       e.slug AS event_slug, e.title AS event_title, e.venue_name AS event_venue, e.start_date_time AS event_start
				FROM squads s
				JOIN users u ON u.id = s.creator_id
				LEFT JOIN events e ON e.id = s.event_id
				WHERE s.id = :id
				""",
				Map.of("id", squadId));

		List<Map<String, Object>> members = db.query("""
				SELECT sm.user_id, sm.role, sm.rsvp_status, sm.joined_at,
				       p.handle, p.display_name, p.avatar_url
				FROM squad_members sm
				JOIN user_profiles p ON p.user_id = sm.user_id
				WHERE sm.squad_id = :id
				ORDER BY CASE WHEN sm.role = 'OWNER' THEN 0 ELSE 1 END, sm.joined_at ASC
				""",
				Map.of("id", squadId),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("userId", rs.getObject("user_id", UUID.class));
					m.put("handle", rs.getString("handle"));
					m.put("displayName", rs.getString("display_name"));
					m.put("avatarUrl", rs.getString("avatar_url"));
					m.put("role", rs.getString("role"));
					m.put("rsvpStatus", rs.getString("rsvp_status"));
					return m;
				});

		String myRsvp = "DECIDING";
		for (Map<String, Object> m : members) {
			if (me.equals(m.get("userId"))) {
				myRsvp = (String) m.get("rsvpStatus");
				break;
			}
		}

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("id", s.get("id"));
		out.put("name", s.get("name"));
		out.put("description", s.get("description"));
		out.put("inviteCode", s.get("invite_code"));
		out.put("creatorReferralCode", s.get("creator_referral_code"));
		out.put("myRsvp", myRsvp);
		if (s.get("event_id") != null) {
			Map<String, Object> ev = new LinkedHashMap<>();
			ev.put("id", s.get("event_id"));
			ev.put("slug", s.get("event_slug"));
			ev.put("title", s.get("event_title"));
			ev.put("venueName", s.get("event_venue"));
			ev.put("startDateTime", s.get("event_start"));
			out.put("event", ev);
		}
		out.put("members", members);
		out.put("messages", listMessages(me, squadId).get("messages"));
		out.put("polls", listPolls(me, squadId));
		return out;
	}

	public Map<String, Object> previewByInviteCode(String code) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT s.id, s.name, s.description, s.invite_code, s.event_id,
				       (SELECT count(*) FROM squad_members m WHERE m.squad_id = s.id) AS member_count,
				       e.slug AS event_slug, e.title AS event_title, e.venue_name AS event_venue, e.start_date_time AS event_start
				FROM squads s
				LEFT JOIN events e ON e.id = s.event_id
				WHERE upper(s.invite_code) = upper(:code)
				""",
				Map.of("code", code == null ? "" : code.trim()));
		if (rows.isEmpty()) throw ApiException.notFound("Squad invite not found");
		Map<String, Object> s = rows.get(0);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("id", s.get("id"));
		out.put("name", s.get("name"));
		out.put("description", s.get("description"));
		out.put("inviteCode", s.get("invite_code"));
		out.put("memberCount", s.get("member_count"));
		if (s.get("event_id") != null) {
			Map<String, Object> ev = new LinkedHashMap<>();
			ev.put("id", s.get("event_id"));
			ev.put("slug", s.get("event_slug"));
			ev.put("title", s.get("event_title"));
			ev.put("venueName", s.get("event_venue"));
			ev.put("startDateTime", s.get("event_start"));
			out.put("event", ev);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> inviteMember(UUID me, UUID squadId, String rawHandle) {
		requireSquadMember(me, squadId);
		String handle = SocialRules.normalizeHandle(rawHandle);
		List<UUID> targets = db.queryForList(
				"SELECT user_id FROM user_profiles WHERE lower(handle) = lower(:h)",
				Map.of("h", handle),
				UUID.class);
		if (targets.isEmpty()) throw ApiException.notFound("Profile @" + handle + " not found");
		UUID targetId = targets.get(0);
		db.update("""
				INSERT INTO squad_members (squad_id, user_id, role, rsvp_status)
				VALUES (:sid, :uid, 'MEMBER', 'DECIDING')
				ON CONFLICT (squad_id, user_id) DO NOTHING
				""",
				Map.of("sid", squadId, "uid", targetId));
		String squadName = db.queryForObject("SELECT name FROM squads WHERE id = :id", Map.of("id", squadId), String.class);
		String myHandle = social.ensureProfile(me);
		users.findById(targetId).ifPresent(u ->
				notify.inApp(u, "social_squad_invite", "@" + myHandle + " added you to the squad '" + squadName + "'."));
		return getSquad(me, squadId);
	}

	@Transactional
	public Map<String, Object> joinByInviteCode(UUID me, String code) {
		social.ensureProfile(me);
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, creator_id FROM squads WHERE upper(invite_code) = upper(:code)",
				Map.of("code", code == null ? "" : code.trim()));
		if (rows.isEmpty()) throw ApiException.notFound("Squad invite link not found");
		UUID squadId = (UUID) rows.get(0).get("id");
		UUID creatorId = (UUID) rows.get(0).get("creator_id");

		db.update("""
				INSERT INTO squad_members (squad_id, user_id, role, rsvp_status)
				VALUES (:sid, :me, 'MEMBER', 'INTERESTED')
				ON CONFLICT (squad_id, user_id) DO NOTHING
				""",
				Map.of("sid", squadId, "me", me));

		// Tie squad joins into the existing /invite referral credit system when the joining member has no referrer yet.
		if (creatorId != null && !creatorId.equals(me)) {
			db.update("UPDATE users SET referred_by = :creator WHERE id = :me AND referred_by IS NULL",
					Map.of("creator", creatorId, "me", me));
		}

		return getSquad(me, squadId);
	}

	@Transactional
	public Map<String, Object> updateRsvp(UUID me, UUID squadId, String rawStatus) {
		requireSquadMember(me, squadId);
		String status = SocialPhasesRules.validateRsvp(rawStatus);
		db.update("UPDATE squad_members SET rsvp_status = :s WHERE squad_id = :sid AND user_id = :me",
				Map.of("s", status, "sid", squadId, "me", me));
		return Map.of("squadId", squadId, "rsvpStatus", status);
	}

	public Map<String, Object> listMessages(UUID me, UUID squadId) {
		requireSquadMember(me, squadId);
		markSquadRead(me, squadId);
		List<Map<String, Object>> messages = db.query("""
				SELECT
				  m.id,
				  m.sender_id,
				  m.body,
				  m.shared_event_id,
				  m.created_at,
				  (SELECT count(*) FROM squad_members om WHERE om.squad_id = m.squad_id AND om.user_id <> m.sender_id) AS other_count,
				  (SELECT count(*) FROM squad_members om WHERE om.squad_id = m.squad_id AND om.user_id <> m.sender_id
				     AND om.last_read_at IS NOT NULL AND om.last_read_at >= m.created_at) AS seen_count,
				  p.handle AS sender_handle,
				  p.display_name AS sender_name,
				  e.slug AS event_slug,
				  e.title AS event_title,
				  e.venue_name AS event_venue,
				  e.start_date_time AS event_start
				FROM squad_messages m
				JOIN user_profiles p ON p.user_id = m.sender_id
				LEFT JOIN events e ON e.id = m.shared_event_id
				WHERE m.squad_id = :sid
				ORDER BY m.created_at ASC
				LIMIT 150
				""",
				Map.of("sid", squadId),
				(rs, rowNum) -> {
					UUID senderId = rs.getObject("sender_id", UUID.class);
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("senderId", senderId);
					row.put("senderHandle", rs.getString("sender_handle"));
					row.put("senderName", rs.getString("sender_name"));
					row.put("isMine", me.equals(senderId));
					row.put("body", rs.getString("body"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					long others = rs.getLong("other_count");
					long seen = rs.getLong("seen_count");
					row.put("seenCount", seen);
					row.put("otherCount", others);
					row.put("tickState", me.equals(senderId) ? SocialPhasesRules.tickState(others > 0 && seen >= others) : null);
					UUID evId = rs.getObject("shared_event_id", UUID.class);
					if (evId != null) {
						Map<String, Object> ev = new LinkedHashMap<>();
						ev.put("id", evId);
						ev.put("slug", rs.getString("event_slug"));
						ev.put("title", rs.getString("event_title"));
						ev.put("venueName", rs.getString("event_venue"));
						ev.put("startDateTime", rs.getObject("event_start", OffsetDateTime.class));
						row.put("sharedEvent", ev);
					}
					return row;
				});
		return Map.of("messages", messages);
	}

	@Transactional
	public Map<String, Object> postMessage(UUID me, UUID squadId, SquadMessageRequest req) {
		requireSquadMember(me, squadId);
		String body = SocialPhasesRules.validateMessageBody(req.body(), req.sharedEventId() != null);
		db.update("""
				INSERT INTO squad_messages (squad_id, sender_id, body, shared_event_id)
				VALUES (:sid, :me, :body, :evId)
				""",
				new MapSqlParameterSource("sid", squadId)
						.addValue("me", me)
						.addValue("body", body)
						.addValue("evId", req.sharedEventId()));
		db.update("UPDATE squads SET updated_at = NOW() WHERE id = :sid", Map.of("sid", squadId));
		return listMessages(me, squadId);
	}

	@Transactional
	public List<Map<String, Object>> createPoll(UUID me, UUID squadId, CreatePollRequest req) {
		requireSquadMember(me, squadId);
		String question = SocialPhasesRules.validatePollQuestion(req.question());
		if (req.options() == null || req.options().size() < 2 || req.options().size() > 6) {
			throw ApiException.bad("Add between 2 and 6 poll options.");
		}
		UUID pollId = db.queryForObject("""
				INSERT INTO squad_polls (squad_id, question, created_by)
				VALUES (:sid, :q, :me)
				RETURNING id
				""",
				Map.of("sid", squadId, "q", question, "me", me),
				UUID.class);
		for (PollOptionInput opt : req.options()) {
			String label = SocialPhasesRules.validatePollOption(opt.label());
			db.update("INSERT INTO squad_poll_options (poll_id, label, event_id) VALUES (:pid, :label, :evId)",
					new MapSqlParameterSource("pid", pollId).addValue("label", label).addValue("evId", opt.eventId()));
		}
		db.update("UPDATE squads SET updated_at = NOW() WHERE id = :sid", Map.of("sid", squadId));
		return listPolls(me, squadId);
	}

	@Transactional
	public List<Map<String, Object>> vote(UUID me, UUID squadId, UUID pollId, UUID optionId) {
		requireSquadMember(me, squadId);
		Integer valid = db.queryForObject("""
				SELECT count(*) FROM squad_poll_options o
				JOIN squad_polls p ON p.id = o.poll_id
				WHERE p.id = :pid AND p.squad_id = :sid AND o.id = :oid AND NOT p.closed
				""",
				Map.of("pid", pollId, "sid", squadId, "oid", optionId),
				Integer.class);
		if (valid == null || valid == 0) {
			throw ApiException.notFound("Poll option not found");
		}
		db.update("""
				INSERT INTO squad_poll_votes (poll_id, option_id, user_id)
				VALUES (:pid, :oid, :me)
				ON CONFLICT (poll_id, user_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = NOW()
				""",
				Map.of("pid", pollId, "oid", optionId, "me", me));
		return listPolls(me, squadId);
	}

	private List<Map<String, Object>> listPolls(UUID me, UUID squadId) {
		List<Map<String, Object>> polls = db.queryForList("""
				SELECT p.id, p.question, p.closed, p.created_at,
				       (SELECT v.option_id FROM squad_poll_votes v WHERE v.poll_id = p.id AND v.user_id = :me) AS my_option_id
				FROM squad_polls p
				WHERE p.squad_id = :sid
				ORDER BY p.created_at DESC
				LIMIT 20
				""",
				Map.of("sid", squadId, "me", me));

		return polls.stream().map(p -> {
			UUID pid = (UUID) p.get("id");
			List<Map<String, Object>> options = db.query("""
					SELECT o.id, o.label, o.event_id,
					       (SELECT count(*) FROM squad_poll_votes v WHERE v.option_id = o.id) AS votes
					FROM squad_poll_options o
					WHERE o.poll_id = :pid
					ORDER BY o.id ASC
					""",
					Map.of("pid", pid),
					(rs, rowNum) -> {
						Map<String, Object> o = new LinkedHashMap<>();
						o.put("id", rs.getObject("id", UUID.class));
						o.put("label", rs.getString("label"));
						o.put("eventId", rs.getObject("event_id", UUID.class));
						o.put("votes", rs.getLong("votes"));
						return o;
					});
			long totalVotes = options.stream().mapToLong(o -> ((Number) o.get("votes")).longValue()).sum();
			Map<String, Object> out = new LinkedHashMap<>();
			out.put("id", pid);
			out.put("question", p.get("question"));
			out.put("closed", p.get("closed"));
			out.put("createdAt", p.get("created_at"));
			out.put("myOptionId", p.get("my_option_id"));
			out.put("totalVotes", totalVotes);
			out.put("options", options);
			return out;
		}).toList();
	}

	/** Records that this member has opened the squad chat, which turns their squad-mates' outgoing ticks gold. */
	private void markSquadRead(UUID me, UUID squadId) {
		db.update("UPDATE squad_members SET last_read_at = NOW() WHERE squad_id = :sid AND user_id = :me",
				Map.of("sid", squadId, "me", me));
	}

	private void requireSquadMember(UUID me, UUID squadId) {
		Integer count = db.queryForObject(
				"SELECT count(*) FROM squad_members WHERE squad_id = :sid AND user_id = :me",
				Map.of("sid", squadId, "me", me),
				Integer.class);
		if (count == null || count == 0) {
			throw ApiException.forbidden("Join this squad to view its chat and polls.");
		}
	}
}
