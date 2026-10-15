package za.vula.api.media;

/** Durable object storage for processed images. Keys look like "gallery/{event}/{id}.jpg". */
public interface ImageStore {
	/** Short name for health/info: "supabase" or "database". */
	String name();

	void put(String key, byte[] bytes, String contentType);

	/** Absolute or API-relative URL a browser or the app can load without signing in. */
	String url(String key);

	void delete(String key);
}
