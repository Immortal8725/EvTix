package za.vula.api.follow;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.media.ImageProcessor;
import za.vula.api.media.ImageStore;
import za.vula.api.security.AccessPolicy;

/**
 * Artists are created by organisers when they tag a line-up. The real artist can claim the profile later;
 * only a super admin can verify a claim, which makes that account the owner and shows the verified badge.
 */
@Service
public class ArtistService {
	private final NamedParameterJdbcTemplate db;
	private final ImageStore store;

	public ArtistService(NamedParameterJdbcTemplate db, ImageStore store) {
		this.db = db;
		this.store = store;
	}

	public List<Map<String, Object>> search(String q) {
		String like = "%" + (q == null ? "" : q.trim().toLowerCase(java.util.Locale.ROOT)) + "%";
		return db.queryForList("SELECT id, name, slug, photo_url AS \"photoUrl\", verified FROM artists WHERE lower(name) LIKE :q ORDER BY verified DESC, name LIMIT 20",
				FollowService.p().addValue("q", like));
	}

	@Transactional
	public Map<String, Object> create(User user, Map<String, Object> body) {
		if (!AccessPolicy.isOrganiser(user.getRole()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Only organisers can add artists");
		}
		String name = ProfileRules.name((String) body.get("name"));
		String base = FollowRules.slug(name);
		String slug = base;
		for (int i = 2; exists(slug); i++) slug = base + "-" + i;
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO artists(id, name, slug, bio, genres, socials, created_by) VALUES (:id, :n, :s, :b, :g, :so, :u)",
				FollowService.p().addValue("id", id).addValue("n", name).addValue("s", slug)
						.addValue("b", ProfileRules.bio((String) body.get("bio")))
						.addValue("g", ProfileRules.genres((List<?>) body.get("genres")))
						.addValue("so", ProfileRules.encodeSocials(ProfileRules.socials((Map<?, ?>) body.get("socials"))))
						.addValue("u", user.getId()));
		return row(id);
	}

	private boolean exists(String slug) {
		Long n = db.queryForObject("SELECT count(*) FROM artists WHERE slug = :s", FollowService.p().addValue("s", slug), Long.class);
		return n != null && n > 0;
	}

	public Map<String, Object> row(UUID id) {
		List<Map<String, Object>> r = db.queryForList("SELECT id, name, slug, photo_url AS \"photoUrl\", bio, genres, verified FROM artists WHERE id = :id",
				FollowService.p().addValue("id", id));
		if (r.isEmpty()) throw ApiException.notFound("Artist not found");
		return r.get(0);
	}

	/** Before a claim is verified the creating organiser may edit; after it, only the artist (or a super admin). */
	void requireEdit(User user, UUID id) {
		if (AccessPolicy.isSuperAdmin(user.getRole())) return;
		Map<String, Object> a = db.queryForMap("SELECT created_by, owner_user_id, verified FROM artists WHERE id = :id", FollowService.p().addValue("id", id));
		boolean verified = Boolean.TRUE.equals(a.get("verified"));
		Object who = verified ? a.get("owner_user_id") : a.get("created_by");
		if (who == null || !who.equals(user.getId())) throw ApiException.forbidden("You cannot edit this artist");
	}

	@Transactional
	public Map<String, Object> update(User user, UUID id, Map<String, Object> body) {
		row(id);
		requireEdit(user, id);
		db.update("UPDATE artists SET name = :n, bio = :b, genres = :g, socials = :so WHERE id = :id",
				FollowService.p().addValue("id", id).addValue("n", ProfileRules.name((String) body.get("name")))
						.addValue("b", ProfileRules.bio((String) body.get("bio")))
						.addValue("g", ProfileRules.genres((List<?>) body.get("genres")))
						.addValue("so", ProfileRules.encodeSocials(ProfileRules.socials((Map<?, ?>) body.get("socials")))));
		return row(id);
	}

	@Transactional
	public Map<String, Object> photo(User user, UUID id, byte[] raw) {
		row(id);
		requireEdit(user, id);
		ImageProcessor.Processed img = ImageProcessor.process(raw);
		String key = "artists/" + id + "/" + UUID.randomUUID() + ".jpg";
		store.put(key, img.full(), "image/jpeg");
		db.update("UPDATE artists SET photo_url = :u WHERE id = :id", FollowService.p().addValue("u", store.url(key)).addValue("id", id));
		return row(id);
	}

	@Transactional
	public Map<String, Object> claim(User user, UUID id, String note) {
		Map<String, Object> a = row(id);
		if (Boolean.TRUE.equals(a.get("verified"))) throw ApiException.conflict("This artist is already verified");
		String n = note == null ? "" : note.trim();
		if (n.length() < 10 || n.length() > 500) throw ApiException.bad("Tell us how we can check it is you (a link to your official page, your manager's email)");
		db.update("UPDATE artists SET claim_user_id = :u, claim_note = :n, claim_at = now() WHERE id = :id",
				FollowService.p().addValue("u", user.getId()).addValue("n", n).addValue("id", id));
		return Map.of("claimed", true, "message", "Thanks. An Azantix admin will check it and add the verified badge.");
	}

	public List<Map<String, Object>> claims() {
		return db.queryForList("SELECT a.id, a.name, a.slug, a.claim_note AS note, a.claim_at AS \"claimAt\", u.first_name AS \"firstName\""
				+ " FROM artists a JOIN users u ON u.id = a.claim_user_id WHERE a.claim_user_id IS NOT NULL AND NOT a.verified ORDER BY a.claim_at",
				FollowService.p());
	}

	/** Super admin only (checked again here, not just in the controller). */
	@Transactional
	public Map<String, Object> verify(User admin, UUID id, boolean approve) {
		if (!AccessPolicy.isSuperAdmin(admin.getRole())) throw ApiException.forbidden("Only a super admin can verify artists");
		if (approve) {
			int n = db.update("UPDATE artists SET owner_user_id = claim_user_id, verified = true, claim_user_id = NULL WHERE id = :id AND claim_user_id IS NOT NULL",
					FollowService.p().addValue("id", id));
			if (n == 0) throw ApiException.bad("No open claim for this artist");
		} else {
			db.update("UPDATE artists SET claim_user_id = NULL, claim_note = NULL, claim_at = NULL WHERE id = :id", FollowService.p().addValue("id", id));
		}
		return row(id);
	}
}
