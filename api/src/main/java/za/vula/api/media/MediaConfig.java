package za.vula.api.media;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

@Configuration
public class MediaConfig {
	private static final Logger log = LoggerFactory.getLogger(MediaConfig.class);

	@Bean
	public ImageStore imageStore(NamedParameterJdbcTemplate db,
			@Value("${vula.media.store:auto}") String store,
			@Value("${vula.media.supabase-url:}") String url,
			@Value("${vula.media.supabase-service-key:}") String key,
			@Value("${vula.media.bucket:azantix-media}") String bucket) {
		boolean supabase = !url.isBlank() && !key.isBlank() && !"database".equalsIgnoreCase(store);
		if ("supabase".equalsIgnoreCase(store) && !supabase) {
			throw new IllegalStateException("MEDIA_STORE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
		}
		if (supabase) {
			SupabaseImageStore s = new SupabaseImageStore(url, key, bucket);
			s.ensureBucket();
			// Post videos can be up to 50 MB; the bucket was created with a 10 MB limit.
			s.ensureFileSizeLimit(50L * 1024 * 1024);
			log.info("Images: Supabase Storage bucket {}", bucket);
			return s;
		}
		log.info("Images: database fallback store (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for Supabase Storage)");
		return new DbImageStore(db);
	}
}
