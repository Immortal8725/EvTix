package za.vula.api.blog;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.domain.User;
import za.vula.api.media.ImageProcessor;
import za.vula.api.media.ImageStore;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;

/** Azantix blog. Reading is public (published only); every write re-checks the writer's role in the database. */
@Service("azantixBlogService")
public class BlogService {
	private static final String COLS = "p.id, p.title, p.slug, p.excerpt, p.cover_url AS \"coverUrl\", p.tags, p.status, "
			+ "p.published_at AS \"publishedAt\", p.updated_at AS \"updatedAt\", p.event_id AS \"eventId\", p.artist_id AS \"artistId\", "
			+ "u.first_name AS \"authorName\"";

	private final NamedParameterJdbcTemplate db;
	private final UserRepo users;
	private final ImageStore store;

	public BlogService(NamedParameterJdbcTemplate db, UserRepo users, ImageStore store) {
		this.db = db;
		this.users = users;
		this.store = store;
	}

	private static MapSqlParameterSource p() {
		return new MapSqlParameterSource();
	}

	// ---- public ----

	public Map<String, Object> list(String tag, Integer page, Integer size) {
		int s = BlogRules.pageSize(size);
		int pg = page == null ? 0 : Math.max(0, page);
		String where = "p.status = 'published'";
		MapSqlParameterSource args = p().addValue("lim", s + 1).addValue("off", pg * s);
		if (tag != null && !tag.isBlank()) {
			where += " AND (',' || p.tags || ',') LIKE :tag";
			args.addValue("tag", "%," + BlogRules.slug(tag) + ",%");
		}
		List<Map<String, Object>> rows = db.queryForList("SELECT " + COLS + " FROM blog_posts p LEFT JOIN users u ON u.id = p.author_id WHERE "
				+ where + " ORDER BY p.published_at DESC LIMIT :lim OFFSET :off", args);
		boolean more = rows.size() > s;
		List<Map<String, Object>> posts = rows.stream().limit(s).map(this::shape).toList();
		return Map.of("posts", posts, "page", pg, "hasMore", more);
	}

	public Map<String, Object> bySlug(String slug) {
		return full(db.queryForList("SELECT " + COLS + ", p.body FROM blog_posts p LEFT JOIN users u ON u.id = p.author_id "
				+ "WHERE p.slug = :s AND p.status = 'published'", p().addValue("s", slug)).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("Post not found")));
	}

	public List<Map<String, Object>> sitemap() {
		return db.queryForList("SELECT slug, updated_at AS \"updatedAt\" FROM blog_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 5000", p());
	}

	// ---- writers ----

	User writer() {
		User u = users.findById(AuthUser.current().id()).orElseThrow(() -> ApiException.unauthorized("Sign in to continue"));
		Integer n = db.queryForObject("SELECT count(*) FROM blog_writers WHERE user_id = :u", p().addValue("u", u.getId()), Integer.class);
		if (!BlogRules.canWrite(u.getRole(), n != null && n > 0)) throw ApiException.forbidden("Only blog writers can do that");
		return u;
	}

	public boolean isWriter() {
		try {
			writer();
			return true;
		} catch (ApiException e) {
			return false;
		}
	}

	public List<Map<String, Object>> mine() {
		writer();
		return db.queryForList("SELECT " + COLS + " FROM blog_posts p LEFT JOIN users u ON u.id = p.author_id ORDER BY p.updated_at DESC LIMIT 200", p())
				.stream().map(this::shape).toList();
	}

	public Map<String, Object> get(UUID id) {
		writer();
		return full(row(id));
	}

	private Map<String, Object> row(UUID id) {
		return db.queryForList("SELECT " + COLS + ", p.body FROM blog_posts p LEFT JOIN users u ON u.id = p.author_id WHERE p.id = :id",
				p().addValue("id", id)).stream().findFirst().orElseThrow(() -> ApiException.notFound("Post not found"));
	}

	@Transactional
	public Map<String, Object> create(Map<String, Object> body) {
		User u = writer();
		UUID id = UUID.randomUUID();
		String title = BlogRules.title(str(body, "title"));
		String slug = BlogRules.slug(str(body, "slug") == null || str(body, "slug").isBlank() ? title : str(body, "slug"));
		try {
			db.update("INSERT INTO blog_posts (id, title, slug, excerpt, body, cover_url, tags, event_id, artist_id, author_id) "
					+ "VALUES (:id, :t, :s, :e, :b, :c, :g, :ev, :ar, :a)", fields(body, title, slug).addValue("id", id).addValue("a", u.getId()));
		} catch (DuplicateKeyException ex) {
			throw ApiException.conflict("Another post already uses that link name");
		}
		return full(row(id));
	}

	@Transactional
	public Map<String, Object> update(UUID id, Map<String, Object> body) {
		writer();
		Map<String, Object> cur = row(id);
		String title = BlogRules.title(body.containsKey("title") ? str(body, "title") : (String) cur.get("title"));
		String slug = BlogRules.slug(body.containsKey("slug") && str(body, "slug") != null ? str(body, "slug") : (String) cur.get("slug"));
		try {
			db.update("UPDATE blog_posts SET title = :t, slug = :s, excerpt = :e, body = :b, cover_url = :c, tags = :g, event_id = :ev, "
					+ "artist_id = :ar, updated_at = now() WHERE id = :id", fields(body, title, slug).addValue("id", id));
		} catch (DuplicateKeyException ex) {
			throw ApiException.conflict("Another post already uses that link name");
		}
		return full(row(id));
	}

	@Transactional
	public Map<String, Object> publish(UUID id, boolean on) {
		writer();
		row(id);
		db.update(on ? "UPDATE blog_posts SET status = 'published', published_at = COALESCE(published_at, :now), updated_at = now() WHERE id = :id"
				: "UPDATE blog_posts SET status = 'draft', updated_at = now() WHERE id = :id",
				p().addValue("id", id).addValue("now", Timestamp.from(OffsetDateTime.now().toInstant())));
		return full(row(id));
	}

	@Transactional
	public Map<String, Object> delete(UUID id) {
		writer();
		row(id);
		db.update("DELETE FROM blog_posts WHERE id = :id", p().addValue("id", id));
		return Map.of("deleted", true);
	}

	public Map<String, Object> uploadCover(byte[] raw) {
		writer();
		ImageProcessor.Processed img = ImageProcessor.processPoster(raw);
		String key = "blog/" + UUID.randomUUID() + ".jpg";
		store.put(key, img.full(), "image/jpeg");
		return Map.of("url", store.url(key));
	}

	// ---- super admin: who may write ----

	public List<Map<String, Object>> writers() {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return db.queryForList("SELECT u.id, u.first_name AS \"name\", u.phone, w.granted_at AS \"grantedAt\" FROM blog_writers w JOIN users u ON u.id = w.user_id ORDER BY w.granted_at DESC", p());
	}

	@Transactional
	public Map<String, Object> grant(String phone, boolean on) {
		AuthUser me = AuthUser.current();
		AccessPolicy.requireSuperAdmin(me);
		User target = users.findByPhone(Util.normalizePhone(phone)).orElseThrow(() -> ApiException.notFound("No Azantix account for that number"));
		if (on) {
			db.update("INSERT INTO blog_writers (user_id, granted_by) SELECT :u, :g WHERE NOT EXISTS (SELECT 1 FROM blog_writers WHERE user_id = :u)",
					p().addValue("u", target.getId()).addValue("g", me.id()));
		} else {
			db.update("DELETE FROM blog_writers WHERE user_id = :u", p().addValue("u", target.getId()));
		}
		return Map.of("userId", target.getId(), "blogWriter", on);
	}

	// ---- helpers ----

	private MapSqlParameterSource fields(Map<String, Object> body, String title, String slug) {
		return p().addValue("t", title).addValue("s", slug).addValue("e", BlogRules.excerpt(str(body, "excerpt")))
				.addValue("b", BlogRules.body(str(body, "body"))).addValue("c", BlogRules.coverUrl(str(body, "coverUrl")))
				.addValue("g", BlogRules.joinTags(BlogRules.tags(body.get("tags"))))
				.addValue("ev", uuid(body.get("eventId"))).addValue("ar", uuid(body.get("artistId")));
	}

	private static String str(Map<String, Object> body, String k) {
		Object v = body == null ? null : body.get(k);
		return v == null ? null : v.toString();
	}

	private static UUID uuid(Object v) {
		if (v == null || v.toString().isBlank()) return null;
		try {
			return UUID.fromString(v.toString());
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("That link is not valid");
		}
	}

	private Map<String, Object> shape(Map<String, Object> r) {
		Map<String, Object> m = new LinkedHashMap<>(r);
		m.put("tags", BlogRules.splitTags((String) r.get("tags")));
		return m;
	}

	private Map<String, Object> full(Map<String, Object> r) {
		Map<String, Object> m = shape(r);
		Object ev = r.get("eventId");
		if (ev != null) {
			db.queryForList("SELECT id, title, slug, start_date_time AS \"startsAt\", venue_name AS \"venueName\", banner_image_url AS \"bannerUrl\" FROM events WHERE id = :id", p().addValue("id", ev))
					.stream().findFirst().ifPresent(e -> m.put("event", e));
		}
		Object ar = r.get("artistId");
		if (ar != null) {
			db.queryForList("SELECT id, name, slug, photo_url AS \"photoUrl\", verified FROM artists WHERE id = :id", p().addValue("id", ar))
					.stream().findFirst().ifPresent(a -> m.put("artist", a));
		}
		return m;
	}
}
