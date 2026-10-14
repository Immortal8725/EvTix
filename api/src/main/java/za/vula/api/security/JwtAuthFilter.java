package za.vula.api.security;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
	private final JwtService jwtService;

	public JwtAuthFilter(JwtService jwtService) {
		this.jwtService = jwtService;
	}

	/** Super admins also carry ROLE_ADMIN so every admin endpoint stays open to them. */
	static List<SimpleGrantedAuthority> authorities(String role) {
		String r = role.toUpperCase();
		if (AccessPolicy.isSuperAdmin(role)) {
			return List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"), new SimpleGrantedAuthority("ROLE_ADMIN"));
		}
		return List.of(new SimpleGrantedAuthority("ROLE_" + r));
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String header = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (header != null && header.startsWith("Bearer ")) {
			try {
				Claims claims = jwtService.parse(header.substring(7));
				UUID userId = UUID.fromString(claims.getSubject());
				String role = String.valueOf(claims.getOrDefault("role", "buyer"));
				AuthUser principal = new AuthUser(
						userId,
						role,
						String.valueOf(claims.getOrDefault("phone", "")),
						claims.get("staffId") != null ? UUID.fromString(claims.get("staffId").toString()) : null,
						claims.get("eventId") != null ? UUID.fromString(claims.get("eventId").toString()) : null,
						claims.get("gate") != null ? claims.get("gate").toString() : null);
				var auth = new UsernamePasswordAuthenticationToken(
						principal, null, authorities(role));
				SecurityContextHolder.getContext().setAuthentication(auth);
			} catch (Exception ignored) {
				SecurityContextHolder.clearContext();
			}
		}
		chain.doFilter(request, response);
	}
}
