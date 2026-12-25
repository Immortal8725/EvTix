package za.vula.api.media;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/**
 * Fallback store: bytes live in Postgres (media_blobs). Survives Render restarts because it is not the local disk,
 * but it eats database space, so production should set the Supabase keys.
 */
public class DbImageStore implements ImageStore {
	private final NamedParameterJdbcTemplate db;

	public DbImageStore(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	@Override
	public String name() {
		return "database";
	}

	@Override
	public void put(String key, byte[] bytes, String contentType) {
		db.update("INSERT INTO media_blobs (storage_key, content_type, data) VALUES (:k, :t, :d) "
				+ "ON CONFLICT (storage_key) DO UPDATE SET data = EXCLUDED.data, content_type = EXCLUDED.content_type",
				new MapSqlParameterSource().addValue("k", key).addValue("t", contentType).addValue("d", bytes));
	}

	@Override
	public String url(String key) {
		return "/api/v1/media/" + key;
	}

	/** Stored content type, e.g. video/mp4 for post videos. Null when missing. */
	public String contentType(String key) {
		var rows = db.queryForList("SELECT content_type FROM media_blobs WHERE storage_key = :k", new MapSqlParameterSource("k", key));
		return rows.isEmpty() ? null : (String) rows.get(0).get("content_type");
	}

	public void delete(String key) {
		db.update("DELETE FROM media_blobs WHERE storage_key = :k", new MapSqlParameterSource("k", key));
	}

	public byte[] read(String key) {
		var rows = db.queryForList("SELECT data FROM media_blobs WHERE storage_key = :k", new MapSqlParameterSource("k", key));
		return rows.isEmpty() ? null : (byte[]) rows.get(0).get("data");
	}
}
