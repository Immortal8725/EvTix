package za.vula.api.follow;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;

/** Private ownership requests from registered phone accounts. This never grants an account role. */
@Service
public class ArtistOnboardingService {
	private final NamedParameterJdbcTemplate db;
	private final ArtistService artists;

	public ArtistOnboardingService(NamedParameterJdbcTemplate db, ArtistService artists) {
		this.db = db;
		this.artists = artists;
	}

	public Map<String, Object> mine(User user) {
		requireRegistered(user);
		List<Map<String, Object>> owned = db.queryForList(
				"SELECT id, name, slug, verified FROM artists WHERE owner_user_id = :u ORDER BY name",
				FollowService.p().addValue("u", user.getId()));
		List<Map<String, Object>> submissions = db.queryForList(
				"SELECT id, name, bio, genres, proof_url AS \"proofUrl\", status FROM artist_onboarding_requests WHERE owner_user_id = :u",
				FollowService.p().addValue("u", user.getId()));
		Map<String, Object> result = new LinkedHashMap<>();
		result.put("artistProfiles", owned);
		result.put("application", submissions.isEmpty() ? null : submissions.get(0));
		return result;
	}

	@Transactional
	public Map<String, Object> submit(User user, String rawName, String rawBio, List<String> genres, String proofUrl) {
		requireRegistered(user);
		String name = ProfileRules.name(rawName);
		String bio = ProfileRules.bio(rawBio);
		String genreList = ProfileRules.genres(genres);
		String proof = ProfileRules.socials(Map.of("website", proofUrl == null ? "" : proofUrl)).get("website");
		if (proof == null) throw ApiException.bad("Add a public HTTPS link that shows this artist is you or that you represent them");
		// Check again under a name lock at publication; do not reserve a name by applying.
		artists.requireAvailableName(name, null, false);
		int changed = db.update("INSERT INTO artist_onboarding_requests(id, owner_user_id, name, bio, genres, proof_url)"
				+ " VALUES (:id, :u, :n, :b, :g, :p)"
				+ " ON CONFLICT (owner_user_id) DO UPDATE SET name = EXCLUDED.name, bio = EXCLUDED.bio, genres = EXCLUDED.genres,"
				+ " proof_url = EXCLUDED.proof_url, status = 'pending', submitted_at = now(), decided_at = NULL, decided_by = NULL"
				+ " WHERE artist_onboarding_requests.status = 'rejected'",
				FollowService.p().addValue("id", UUID.randomUUID()).addValue("u", user.getId()).addValue("n", name)
						.addValue("b", bio).addValue("g", genreList).addValue("p", proof));
		if (changed == 0) throw ApiException.conflict("This account already has a pending or approved new artist application.");
		return mine(user);
	}

	public List<Map<String, Object>> pending(User admin) {
		requireReviewer(admin);
		// No phone numbers, sign-in emails or private account identifiers in the review queue.
		return db.queryForList(
				"SELECT id, name, bio, genres, proof_url AS \"proofUrl\", submitted_at AS \"submittedAt\""
						+ " FROM artist_onboarding_requests WHERE status = 'pending' ORDER BY submitted_at LIMIT 100",
				FollowService.p());
	}

	@Transactional
	public Map<String, Object> decide(User admin, UUID id, String decision) {
		requireReviewer(admin);
		if (!"approve".equals(decision) && !"reject".equals(decision)) throw ApiException.bad("Choose approve or reject");
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT r.owner_user_id, r.name, r.bio, r.genres, u.is_active AND u.registered_at IS NOT NULL AS registered_active"
						+ " FROM artist_onboarding_requests r JOIN users u ON u.id = r.owner_user_id"
						+ " WHERE r.id = :id AND r.status = 'pending' FOR UPDATE OF r, u",
				FollowService.p().addValue("id", id));
		if (rows.isEmpty()) throw ApiException.notFound("No pending artist application");
		Map<String, Object> request = rows.get(0);
		boolean approve = "approve".equals(decision);
		if (approve) {
			if (!Boolean.TRUE.equals(request.get("registered_active"))) {
				throw ApiException.conflict("The applicant no longer has an active registered account");
			}
			artists.createApproved(admin, id, (UUID) request.get("owner_user_id"), (String) request.get("name"),
					(String) request.get("bio"), (String) request.get("genres"));
		}
		String status = approve ? "approved" : "rejected";
		db.update("UPDATE artist_onboarding_requests SET status = :s, decided_by = :a, decided_at = now() WHERE id = :id",
				FollowService.p().addValue("id", id).addValue("s", status).addValue("a", admin.getId()));
		return Map.of("id", id, "status", status);
	}

	private static void requireRegistered(User user) {
		if (!user.isActive() || !user.isRegistered() || user.getPhone() == null || user.getPhone().isBlank()) {
			throw ApiException.forbidden("Finish registering your Azantix phone account first");
		}
	}

	private static void requireReviewer(User user) {
		if (!user.isActive() || !AccessPolicy.isSuperAdmin(user.getRole())) throw ApiException.forbidden("Only a super admin can review artist applications");
	}
}
