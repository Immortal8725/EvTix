package za.vula.api.ops;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

/**
 * Counts traffic and server errors for alerts, counts event page views for the demand forecast, and degrades gracefully:
 * in read-only mode writes get a friendly 503, and anonymous event browsing is served from the last good copy.
 */
@Component
@Order(-50)
public class TrafficFilter extends OncePerRequestFilter {
	private final DegradeState degrade;
	private final RateWindow requests = new RateWindow(60), errors = new RateWindow(60);
	private final Map<String, byte[]> lastGood = java.util.Collections.synchronizedMap(new LinkedHashMap<>(256, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<String, byte[]> e) {
			return size() > 500;
		}
	});
	private final Map<UUID, AtomicLong> views = new ConcurrentHashMap<>();

	public TrafficFilter(DegradeState degrade) {
		this.degrade = degrade;
	}

	static boolean browse(String method, String path, String auth) {
		return "GET".equals(method) && auth == null && (path.equals("/api/v1/events") || (path.startsWith("/api/v1/events/")
				&& path.chars().filter(c -> c == '/').count() == 4));
	}

	static UUID viewedEvent(String method, String path) {
		if (!"GET".equals(method) || !path.startsWith("/api/v1/events/")) return null;
		String rest = path.substring("/api/v1/events/".length());
		if (rest.contains("/")) return null;
		try {
			return UUID.fromString(rest);
		} catch (IllegalArgumentException e) {
			return null;
		}
	}

	@Override
	protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
		String path = req.getRequestURI(), method = req.getMethod();
		long now = System.currentTimeMillis();
		requests.hit(now);
		UUID ev = viewedEvent(method, path);
		if (ev != null) views.computeIfAbsent(ev, k -> new AtomicLong()).incrementAndGet();
		boolean write = !("GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method));
		if (degrade.readOnly() && write && !DegradeState.allowedWrite(path)) {
			res.setStatus(503);
			res.setHeader("Retry-After", "60");
			res.setContentType("application/json");
			res.getOutputStream().write(("{\"status\":503,\"readOnly\":true,\"error\":\"" + DegradeState.MESSAGE + "\"}").getBytes(StandardCharsets.UTF_8));
			return;
		}
		String key = path + "?" + (req.getQueryString() == null ? "" : req.getQueryString());
		boolean browse = browse(method, path, req.getHeader("Authorization"));
		if (browse && degrade.readOnly() && lastGood.containsKey(key)) {
			serveCached(res, key);
			return;
		}
		if (!browse) {
			try {
				chain.doFilter(req, res);
			} finally {
				if (res.getStatus() >= 500) errors.hit(now);
			}
			return;
		}
		ContentCachingResponseWrapper wrap = new ContentCachingResponseWrapper(res);
		try {
			chain.doFilter(req, wrap);
		} catch (ServletException | IOException | RuntimeException e) {
			errors.hit(now);
			if (lastGood.containsKey(key)) {
				wrap.resetBuffer();
				serveCached(res, key);
				return;
			}
			throw e;
		}
		if (wrap.getStatus() >= 500) {
			errors.hit(now);
			if (lastGood.containsKey(key)) {
				wrap.resetBuffer();
				serveCached(res, key);
				return;
			}
		} else if (wrap.getStatus() == 200) {
			lastGood.put(key, wrap.getContentAsByteArray());
		}
		wrap.copyBodyToResponse();
	}

	private void serveCached(HttpServletResponse res, String key) throws IOException {
		res.setStatus(200);
		res.setContentType("application/json");
		res.setHeader("X-Azantix-Degraded", "cached");
		res.setHeader("Cache-Control", "public, max-age=30, stale-if-error=600");
		res.getOutputStream().write(lastGood.get(key));
	}

	public double errorRate() {
		long now = System.currentTimeMillis();
		long r = requests.count(now);
		return r == 0 ? 0 : (double) errors.count(now) / r;
	}

	public int requestsPerMinute() {
		return (int) requests.count(System.currentTimeMillis());
	}

	/** Views since the last call, then reset (flushed to the events table by the forecast job). */
	public Map<UUID, Long> drainViews() {
		Map<UUID, Long> out = new LinkedHashMap<>();
		views.forEach((k, v) -> {
			long n = v.getAndSet(0);
			if (n > 0) out.put(k, n);
		});
		return out;
	}
}
