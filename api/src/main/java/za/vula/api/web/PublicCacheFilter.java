package za.vula.api.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Lets CDNs and phones cache anonymous event browsing briefly. Signed-in requests are never cached. */
@Component
public class PublicCacheFilter extends OncePerRequestFilter {
	static boolean cacheable(String method, String path, String authorization) {
		if (!"GET".equals(method) || authorization != null) return false;
		return path.equals("/api/v1/events") || (path.startsWith("/api/v1/events/") && !path.contains("/queue")
				&& !path.contains("/resale") && !path.contains("/onsale"));
	}

	@Override
	protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
		if (cacheable(req.getMethod(), req.getRequestURI(), req.getHeader("Authorization"))) {
			res.setHeader("Cache-Control", "public, max-age=15, s-maxage=30, stale-while-revalidate=300, stale-if-error=3600");
			res.setHeader("CDN-Cache-Control", "public, s-maxage=30, stale-while-revalidate=300, stale-if-error=3600");
			res.setHeader("Vary", "Authorization, Accept-Encoding");
		}
		chain.doFilter(req, res);
	}
}
