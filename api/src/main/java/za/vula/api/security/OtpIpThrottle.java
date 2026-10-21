package za.vula.api.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Caps sign-in code requests per network address, on top of the per-number limits in OtpPolicy. Every SMS costs money,
 * so a bot cycling through numbers from one address is stopped after {@value #MAX_PER_WINDOW} codes in 10 minutes.
 * Uses the first X-Forwarded-For hop (Render's proxy). Memory only; resets on restart.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class OtpIpThrottle extends OncePerRequestFilter {
	static final int MAX_PER_WINDOW = 12;
	static final long WINDOW_MS = 10 * 60 * 1000L;
	private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

	@Override
	protected boolean shouldNotFilter(HttpServletRequest req) {
		return !("POST".equalsIgnoreCase(req.getMethod()) && req.getRequestURI().endsWith("/api/v1/auth/otp/request"));
	}

	@Override
	protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
		if (!allow(clientIp(req), System.currentTimeMillis())) {
			res.setStatus(429);
			res.setHeader("Retry-After", "600");
			res.setContentType("application/json");
			res.getWriter().write("{\"error\":\"Too many sign-in codes from this network. Try again in 10 minutes.\",\"status\":429}");
			return;
		}
		chain.doFilter(req, res);
	}

	boolean allow(String ip, long now) {
		if (hits.size() > 50_000) hits.clear();
		Deque<Long> q = hits.computeIfAbsent(ip, k -> new ArrayDeque<>());
		synchronized (q) {
			while (!q.isEmpty() && now - q.peekFirst() > WINDOW_MS) q.pollFirst();
			if (q.size() >= MAX_PER_WINDOW) return false;
			q.addLast(now);
			return true;
		}
	}

	static String clientIp(HttpServletRequest req) {
		String f = req.getHeader("X-Forwarded-For");
		if (f != null && !f.isBlank()) return f.split(",")[0].trim();
		return req.getRemoteAddr();
	}
}
