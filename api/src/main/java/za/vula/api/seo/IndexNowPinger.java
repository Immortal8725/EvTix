package za.vula.api.seo;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import za.vula.api.domain.Event;

/**
 * Tells Bing (and other IndexNow engines) when a public event page changes, so it is recrawled quickly.
 * Does nothing unless INDEXNOW_KEY is set; the web serves the same key at /indexnow-key.txt.
 * Fire-and-forget after the transaction commits: a failed ping never affects the organiser.
 */
@Component
public class IndexNowPinger {

	private static final Logger log = LoggerFactory.getLogger(IndexNowPinger.class);
	static final String ENDPOINT = "https://api.indexnow.org/indexnow";

	private final String key;
	private final String site;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

	public IndexNowPinger(@Value("${INDEXNOW_KEY:}") String key,
			@Value("${INDEXNOW_SITE:https://www.azantix.co.za}") String site) {
		this.key = key == null ? "" : key.trim();
		this.site = site.replaceAll("/+$", "");
	}

	public boolean enabled() {
		return key.matches("[A-Za-z0-9-]{8,128}");
	}

	/** Public events only: drafts and other countries are not pinged. Cancelled pages change, so they are. */
	public static boolean worthPinging(Event e) {
		if (e == null || e.getSlug() == null) return false;
		String status = e.getStatus();
		boolean publicStatus = "published".equals(status) || "cancelled".equals(status) || "taken_down".equals(status);
		String country = e.getCountry() == null ? "ZA" : e.getCountry();
		return publicStatus && "ZA".equalsIgnoreCase(country);
	}

	static String payload(String site, String key, List<String> urls) {
		String host = URI.create(site).getHost();
		StringBuilder list = new StringBuilder();
		for (String u : urls) {
			if (list.length() > 0) list.append(',');
			list.append('"').append(u.replace("\\", "\\\\").replace("\"", "\\\"")).append('"');
		}
		return "{\"host\":\"" + host + "\",\"key\":\"" + key + "\",\"keyLocation\":\"" + site + "/indexnow-key.txt\",\"urlList\":[" + list + "]}";
	}

	List<String> urlsFor(Event e) {
		return List.of(site + "/events/" + e.getSlug(), site + "/sitemap.xml");
	}

	public void eventChanged(Event e) {
		if (!enabled() || !worthPinging(e)) return;
		String body = payload(site, key, urlsFor(e));
		Runnable send = () -> CompletableFuture.runAsync(() -> post(body));
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					send.run();
				}
			});
		} else {
			send.run();
		}
	}

	private void post(String body) {
		try {
			HttpRequest req = HttpRequest.newBuilder(URI.create(ENDPOINT))
					.timeout(Duration.ofSeconds(10))
					.header("Content-Type", "application/json; charset=utf-8")
					.POST(HttpRequest.BodyPublishers.ofString(body))
					.build();
			HttpResponse<Void> res = http.send(req, HttpResponse.BodyHandlers.discarding());
			if (res.statusCode() >= 300) log.info("IndexNow answered {}", res.statusCode());
		} catch (Exception ex) {
			log.info("IndexNow ping skipped: {}", ex.getClass().getSimpleName());
		}
	}
}
