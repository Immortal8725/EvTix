package za.vula.api.onsale;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Scales the API on Render ahead of a big on-sale. Off unless RENDER_API_KEY and RENDER_SERVICE_ID are set. With Render
 * autoscaling on (see docs/scaling.md) this raises the floor; without it, it sets the instance count directly.
 */
@Component
public class RenderScaler {
	private static final Logger log = LoggerFactory.getLogger(RenderScaler.class);
	private final String key = System.getenv("RENDER_API_KEY");
	private final String service = System.getenv("RENDER_SERVICE_ID");
	final int up = parse(System.getenv("ONSALE_SCALE_UP_INSTANCES"), 3);
	final int down = parse(System.getenv("ONSALE_SCALE_DOWN_INSTANCES"), 1);
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

	static int parse(String v, int d) {
		try {
			return v == null || v.isBlank() ? d : Math.max(1, Integer.parseInt(v.trim()));
		} catch (NumberFormatException e) {
			return d;
		}
	}

	public boolean configured() {
		return key != null && !key.isBlank() && service != null && !service.isBlank();
	}

	public boolean scaleTo(int instances) {
		if (!configured()) {
			log.info("onsale.scale skipped: RENDER_API_KEY / RENDER_SERVICE_ID not set (wanted {} instances)", instances);
			return false;
		}
		try {
			HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.render.com/v1/services/" + service + "/scale"))
					.timeout(Duration.ofSeconds(10)).header("Authorization", "Bearer " + key).header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString("{\"numInstances\":" + instances + "}")).build();
			int code = http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
			log.info("onsale.scale to {} instances: HTTP {}", instances, code);
			return code / 100 == 2;
		} catch (Exception e) {
			log.warn("onsale.scale failed: {}", e.getClass().getSimpleName());
			return false;
		}
	}
}
