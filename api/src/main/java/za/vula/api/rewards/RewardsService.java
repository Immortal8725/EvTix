package za.vula.api.rewards;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RewardsService {
	private final NamedParameterJdbcTemplate db;

	public RewardsService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	/**
	 * Catch up on points from what already happened: scanned tickets, credited referrals, filled groups. Idempotent through
	 * the (user, reason, ref) key, so it is safe to run on every read.
	 */
	@Transactional
	public int sync(UUID user) {
		var p = new MapSqlParameterSource("u", user);
		int n = db.update("INSERT INTO reward_points (user_id, points, reason, ref, note) SELECT DISTINCT ON (t.event_id) :u, " + RewardRules.ATTEND
				+ ", 'attend', t.event_id::text, 'Went to ' || e.title FROM tickets t JOIN events e ON e.id = t.event_id "
				+ "WHERE t.user_id = :u AND t.status = 'used' ON CONFLICT DO NOTHING", p);
		n += db.update("INSERT INTO reward_points (user_id, points, reason, ref, note) SELECT :u, " + RewardRules.REFERRAL
				+ ", 'referral', r.id::text, 'A friend you invited bought tickets' FROM referrals r WHERE r.referrer_id = :u AND r.status = 'credited' "
				+ "ON CONFLICT DO NOTHING", p);
		n += db.update("INSERT INTO reward_points (user_id, points, reason, ref, note) SELECT :u, " + RewardRules.GROUP_LEADER
				+ ", 'group_leader', g.id::text, 'Got the group together for ' || e.title FROM group_bookings g JOIN events e ON e.id = g.event_id "
				+ "WHERE g.leader_user_id = :u AND g.status IN ('complete','completed','paid') ON CONFLICT DO NOTHING", p);
		return n;
	}

	public Map<String, Object> view(UUID user) {
		sync(user);
		Integer total = db.queryForObject("SELECT coalesce(sum(points), 0) FROM reward_points WHERE user_id = :u", Map.of("u", user), Integer.class);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("total", total);
		out.put("tier", RewardRules.tier(total));
		out.put("toNext", RewardRules.toNext(total));
		out.put("friendsGoing", Boolean.TRUE.equals(db.queryForObject("SELECT friends_going_opt_in FROM users WHERE id = :u", Map.of("u", user), Boolean.class)));
		out.put("history", db.queryForList("SELECT points, reason, note, created_at AS \"createdAt\" FROM reward_points WHERE user_id = :u "
				+ "ORDER BY created_at DESC LIMIT 100", Map.of("u", user)));
		return out;
	}

	public Map<String, Object> setFriendsGoing(UUID user, boolean on) {
		db.update("UPDATE users SET friends_going_opt_in = :on WHERE id = :u", Map.of("on", on, "u", user));
		return Map.of("friendsGoing", on);
	}

	/**
	 * Friends are people you've shared a group booking with or invited (either way). Both sides must have opted in. Only
	 * first names come back.
	 */
	public Map<String, Object> friendsGoing(UUID viewer, UUID event) {
		Boolean me = db.queryForObject("SELECT friends_going_opt_in FROM users WHERE id = :u", Map.of("u", viewer), Boolean.class);
		if (!RewardRules.showFriend(Boolean.TRUE.equals(me), true)) {
			return Map.of("optedIn", false, "friends", List.of(), "count", 0);
		}
		List<String> names = db.queryForList("""
				WITH friends AS (
				  SELECT referee_id AS f FROM referrals WHERE referrer_id = :u
				  UNION SELECT referrer_id FROM referrals WHERE referee_id = :u
				  UNION SELECT m2.user_id FROM group_booking_members m1 JOIN group_booking_members m2 ON m2.group_booking_id = m1.group_booking_id
				    WHERE m1.user_id = :u
				  UNION SELECT g.leader_user_id FROM group_bookings g JOIN group_booking_members m ON m.group_booking_id = g.id WHERE m.user_id = :u
				  UNION SELECT m.user_id FROM group_bookings g JOIN group_booking_members m ON m.group_booking_id = g.id WHERE g.leader_user_id = :u
				  UNION SELECT f1.following_id FROM user_follows f1 JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
				    WHERE f1.follower_id = :u AND f1.status = 'ACCEPTED' AND f2.status = 'ACCEPTED'
				)
				SELECT DISTINCT u.first_name FROM friends f JOIN users u ON u.id = f.f
				JOIN tickets t ON t.user_id = u.id AND t.event_id = :e AND t.status IN ('valid','used')
				WHERE u.id <> :u AND u.friends_going_opt_in AND u.first_name IS NOT NULL ORDER BY 1 LIMIT 20
				""", new MapSqlParameterSource("u", viewer).addValue("e", event), String.class);
		return Map.of("optedIn", true, "friends", names, "count", names.size());
	}
}
