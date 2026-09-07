package za.vula.api.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;
import za.vula.api.config.VulaProperties;

@Service
public class JwtService {
	private final VulaProperties props;

	public JwtService(VulaProperties props) {
		this.props = props;
	}

	private SecretKey key() {
		byte[] bytes = props.jwt().secret().getBytes(StandardCharsets.UTF_8);
		if (bytes.length < 32) {
			bytes = java.util.Arrays.copyOf(bytes, 32);
		}
		return Keys.hmacShaKeyFor(bytes);
	}

	public String accessToken(UUID userId, String role, String phone, Map<String, Object> extra) {
		Instant now = Instant.now();
		var builder = Jwts.builder()
				.subject(userId.toString())
				.claim("role", role)
				.claim("phone", phone)
				.issuedAt(Date.from(now))
				.expiration(Date.from(now.plus(props.jwt().accessHours(), ChronoUnit.HOURS)));
		if (extra != null) {
			extra.forEach(builder::claim);
		}
		return builder.signWith(key()).compact();
	}

	public String refreshToken(UUID userId) {
		Instant now = Instant.now();
		return Jwts.builder()
				.subject(userId.toString())
				.claim("typ", "refresh")
				.issuedAt(Date.from(now))
				.expiration(Date.from(now.plus(props.jwt().refreshDays(), ChronoUnit.DAYS)))
				.signWith(key())
				.compact();
	}

	public Claims parse(String token) {
		return Jwts.parser().verifyWith(key()).build().parseSignedClaims(token).getPayload();
	}
}
