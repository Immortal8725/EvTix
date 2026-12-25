package za.vula.api.config;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import za.vula.api.common.HttpAccess;
import za.vula.api.security.JwtAuthFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

	@Bean
	PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	@Bean
	SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtAuthFilter) throws Exception {
		http.csrf(csrf -> csrf.disable())
				.cors(Customizer.withDefaults())
				.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				.exceptionHandling(ex -> ex
						.authenticationEntryPoint((req, res, e) -> writeJson(res, 401, "Sign in to continue"))
						.accessDeniedHandler((req, res, e) -> writeJson(res, 403, "You do not have access to that")))
				.authorizeHttpRequests(auth -> auth
						.requestMatchers("/actuator/**", "/api/v1/auth/**", "/api/v1/webhooks/**", "/api/v1/test-pay/**",
								"/api/v1/health", "/health", "/api/v1/staff/login", "/api/v1/affiliates/click", "/error")
						.permitAll()
						.requestMatchers(HttpMethod.GET, "/api/v1/events", "/api/v1/events/**")
						.permitAll()
						.requestMatchers(HttpMethod.GET, "/api/v1/stokvels").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/v1/help/requests").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/v1/feed/interactions").permitAll()
						.requestMatchers(HttpMethod.GET, HttpAccess.PUBLIC_GET).permitAll()
						.anyRequest()
						.authenticated())
				.addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
		return http.build();
	}

	@Bean
	CorsConfigurationSource corsConfigurationSource(
			@org.springframework.beans.factory.annotation.Value("${CORS_ALLOWED_ORIGINS:*}") String allowedOrigins) {
		CorsConfiguration cfg = new CorsConfiguration();
		// Production: set CORS_ALLOWED_ORIGINS=https://azantix.co.za,https://www.azantix.co.za. Mobile apps send no Origin.
		cfg.setAllowedOriginPatterns(corsOrigins(allowedOrigins));
		cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		cfg.setAllowedHeaders(List.of("*"));
		cfg.setAllowCredentials(false);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", cfg);
		return source;
	}

	static List<String> corsOrigins(String raw) {
		List<String> list = java.util.Arrays.stream(raw == null ? new String[0] : raw.split(","))
				.map(String::trim).filter(v -> !v.isEmpty()).toList();
		return list.isEmpty() ? List.of("*") : list;
	}

	private static void writeJson(HttpServletResponse res, int status, String error) throws IOException {
		res.setStatus(status);
		res.setContentType("application/json");
		res.setCharacterEncoding("UTF-8");
		res.getWriter().write("{\"error\":\"" + error + "\",\"status\":" + status + "}");
	}
}
