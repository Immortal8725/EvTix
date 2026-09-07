package za.vula.api.config;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "vula")
public record VulaProperties(
		boolean demo,
		Jwt jwt,
		Qr qr,
		Platform platform,
		Payout payout,
		Growth growth
) {
	public record Jwt(String secret, int accessHours, int refreshDays) {}
	public record Qr(String hmacSecret, int windowHours) {}
	public record Platform(BigDecimal feePercentage, BigDecimal feeFixed, int holdSeconds, int maxTicketsPerOrder) {}
	public record Payout(int rollingHours) {}
	public record Growth(BigDecimal referralCredit, BigDecimal resaleCap) {}
}
