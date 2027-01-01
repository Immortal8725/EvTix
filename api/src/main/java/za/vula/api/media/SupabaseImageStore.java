package za.vula.api.media;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import za.vula.api.common.ApiException;

/** Supabase Storage over its REST API, using a public-read bucket. The service-role key never leaves the server. */
public class SupabaseImageStore implements ImageStore {
	private static final Logger log = LoggerFactory.getLogger(SupabaseImageStore.class);
	private final String base;
	private final String key;
	private final String bucket;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	public SupabaseImageStore(String url, String serviceKey, String bucket) {
		this.base = url.replaceAll("/+$", "");
		this.key = serviceKey;
		this.bucket = bucket;
	}

	@Override
	public String name() {
		return "supabase";
	}

	/** Creates the public bucket if it is missing. Safe to call on every start. */
	public void ensureBucket() {
		try {
			String body = "{\"id\":\"" + bucket + "\",\"name\":\"" + bucket + "\",\"public\":true,\"file_size_limit\":10485760}";
			HttpResponse<String> r = http.send(req("/storage/v1/bucket").header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
			if (r.statusCode() >= 300 && !r.body().contains("already exists") && r.statusCode() != 409) {
				log.warn("Supabase bucket check returned {}", r.statusCode());
			}
		} catch (Exception ex) {
			log.warn("Supabase bucket check failed: {}", ex.getMessage());
		}
	}

	/**
	 * Raises the bucket file size limit when it is lower than needed (post videos up to 50 MB).
	 * Never lowers an existing limit, and leaves the allowed MIME types as they are.
	 */
	public void ensureFileSizeLimit(long minBytes) {
		try {
			HttpResponse<String> g = http.send(req("/storage/v1/bucket/" + bucket).GET().build(), HttpResponse.BodyHandlers.ofString());
			if (g.statusCode() >= 300) {
				log.warn("Supabase bucket read returned {}", g.statusCode());
				return;
			}
			java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"file_size_limit\"\\s*:\\s*(\\d+|null)").matcher(g.body());
			if (!m.find() || "null".equals(m.group(1))) return;
			long current = Long.parseLong(m.group(1));
			if (current >= minBytes) return;
			HttpResponse<String> u = http.send(req("/storage/v1/bucket/" + bucket).header("Content-Type", "application/json")
					.PUT(HttpRequest.BodyPublishers.ofString("{\"file_size_limit\":" + minBytes + "}")).build(), HttpResponse.BodyHandlers.ofString());
			if (u.statusCode() >= 300) log.warn("Supabase bucket limit update returned {}", u.statusCode());
			else log.info("Raised Supabase bucket {} file size limit from {} to {} bytes", bucket, current, minBytes);
		} catch (Exception ex) {
			log.warn("Supabase bucket limit check failed: {}", ex.getMessage());
		}
	}

	private HttpRequest.Builder req(String path) {
		return HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(120))
				.header("Authorization", "Bearer " + key).header("apikey", key);
	}

	@Override
	public void put(String objectKey, byte[] bytes, String contentType) {
		try {
			HttpResponse<String> r = http.send(req("/storage/v1/object/" + bucket + "/" + objectKey)
					.header("Content-Type", contentType).header("x-upsert", "true").header("Cache-Control", "max-age=31536000")
					.POST(HttpRequest.BodyPublishers.ofByteArray(bytes)).build(), HttpResponse.BodyHandlers.ofString());
			if (r.statusCode() >= 300) {
				log.warn("Supabase upload failed with {}", r.statusCode());
				throw ApiException.bad("The photo could not be stored. Please try again.");
			}
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			log.warn("Supabase upload error: {}", ex.getMessage());
			throw ApiException.bad("The photo could not be stored. Please try again.");
		}
	}

	@Override
	public String url(String objectKey) {
		return base + "/storage/v1/object/public/" + bucket + "/" + objectKey;
	}

	@Override
	public void delete(String objectKey) {
		try {
			http.send(req("/storage/v1/object/" + bucket + "/" + objectKey).DELETE().build(), HttpResponse.BodyHandlers.discarding());
		} catch (Exception ex) {
			log.warn("Supabase delete error: {}", ex.getMessage());
		}
	}
}
