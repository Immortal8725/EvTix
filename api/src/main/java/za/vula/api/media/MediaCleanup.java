package za.vula.api.media;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Removes uploaded images nothing points at any more: a banner replaced or never used, a gallery photo whose
 * row is gone, a portfolio photo that was deleted. Uploads younger than the grace period are left alone, because
 * an organiser uploads a banner before saving the event. Runs nightly; VULA_MEDIA_CLEANUP=false switches it off.
 */
@Service
public class MediaCleanup {
	private static final Logger log = LoggerFactory.getLogger(MediaCleanup.class);
	static final Duration GRACE = Duration.ofHours(24);
	static final int BATCH = 500;

	private final NamedParameterJdbcTemplate db;
	private final ImageStore store;

	public MediaCleanup(NamedParameterJdbcTemplate db, ImageStore store) {
		this.db = db;
		this.store = store;
	}

	/** media_objects rows older than the grace period that no event, gallery row or portfolio item uses. */
	static final String ORPHANS = "SELECT m.id, m.storage_key, m.thumb_key, m.purpose FROM media_objects m "
			+ "WHERE m.created_at < NOW() - make_interval(hours => :h) AND ("
			+ " (m.purpose = 'banner' AND NOT EXISTS (SELECT 1 FROM events e WHERE e.banner_image_url LIKE '%' || m.storage_key || '%'"
			+ "   OR e.banner_image_url LIKE '%' || m.thumb_key || '%'))"
			+ " OR (m.purpose = 'gallery' AND NOT EXISTS (SELECT 1 FROM event_photos p WHERE p.media_id = m.id))"
			+ " OR (m.purpose = 'portfolio' AND NOT EXISTS (SELECT 1 FROM crew_portfolio c WHERE c.url LIKE '%' || m.storage_key || '%'))"
			+ ") ORDER BY m.created_at LIMIT :n";

	/** Fallback-store blobs whose media_objects row is gone (for example after a failed upload). */
	static final String STRAY_BLOBS = "SELECT b.storage_key FROM media_blobs b WHERE b.created_at < NOW() - make_interval(hours => :h) "
			+ "AND NOT EXISTS (SELECT 1 FROM media_objects m WHERE m.storage_key = b.storage_key OR m.thumb_key = b.storage_key) LIMIT :n";

	@Scheduled(cron = "${VULA_MEDIA_CLEANUP_CRON:0 30 3 * * *}", zone = "Africa/Johannesburg")
	public void nightly() {
		if ("false".equalsIgnoreCase(System.getenv("VULA_MEDIA_CLEANUP"))) {
			return;
		}
		try {
			Map<String, Object> r = run(false);
			log.info("Media clean-up: {}", r);
		} catch (Exception e) {
			log.warn("Media clean-up failed", e);
		}
	}

	public Map<String, Object> run(boolean dryRun) {
		MapSqlParameterSource args = new MapSqlParameterSource("h", (int) GRACE.toHours()).addValue("n", BATCH);
		List<Map<String, Object>> orphans = db.queryForList(ORPHANS, args);
		List<String> blobs = db.queryForList(STRAY_BLOBS, args, String.class);
		int removed = 0;
		int failed = 0;
		Map<String, Integer> byPurpose = new LinkedHashMap<>();
		for (Map<String, Object> o : orphans) {
			byPurpose.merge(String.valueOf(o.get("purpose")), 1, Integer::sum);
			if (dryRun) {
				continue;
			}
			try {
				store.delete((String) o.get("storage_key"));
				store.delete((String) o.get("thumb_key"));
				db.update("DELETE FROM media_objects WHERE id = :id", new MapSqlParameterSource("id", (UUID) o.get("id")));
				removed++;
			} catch (Exception e) {
				failed++;
			}
		}
		if (!dryRun) {
			for (String k : blobs) {
				db.update("DELETE FROM media_blobs WHERE storage_key = :k", new MapSqlParameterSource("k", k));
			}
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("dryRun", dryRun);
		out.put("orphans", orphans.size());
		out.put("byPurpose", byPurpose);
		out.put("removed", removed);
		out.put("failed", failed);
		out.put("strayBlobs", blobs.size());
		out.put("graceHours", GRACE.toHours());
		return out;
	}
}
