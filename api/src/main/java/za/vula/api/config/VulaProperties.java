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
		Growth growth,
		Payments payments,
		Twilio twilio,
		Wallet wallet,
		Kafka kafka,
		Mail mail,
		String publicWeb,
		String supportEmail
) {
	public record Jwt(String secret, int accessHours, int refreshDays) {}
	public record Qr(String hmacSecret, int windowHours) {}
	public record Platform(BigDecimal feePercentage, BigDecimal feeFixed, int holdSeconds, int maxTicketsPerOrder,
			BigDecimal whatsappCost) {}
	public record Payout(int rollingHours) {}
	public record Growth(BigDecimal referralCredit, BigDecimal resaleCap) {}
	public record Payments(
			String peachEntityId,
			String peachBearer,
			String peachWebhookSecret,
			String peachBaseUrl,
			String paystackSecret,
			String mpesaConsumerKey,
			String mpesaConsumerSecret,
			String mpesaShortcode,
			String mpesaPasskey,
			String mpesaCallbackUrl,
			String mpesaCallbackSecret,
			String mpesaBaseUrl
	) {
		public boolean peachLive() {
			return peachEntityId != null && !peachEntityId.isBlank() && peachBearer != null && !peachBearer.isBlank();
		}
		public boolean paystackLive() {
			return paystackSecret != null && !paystackSecret.isBlank();
		}
		public boolean mpesaLive() {
			return mpesaConsumerKey != null && !mpesaConsumerKey.isBlank() && mpesaPasskey != null && !mpesaPasskey.isBlank();
		}
	}
	public record Twilio(String accountSid, String authToken, String whatsappFrom, String bookingTemplate,
			String failedTemplate, String waitlistTemplate, String refundTemplate, String stokvelTemplate,
			String groupTemplate) {
		public boolean live() {
			return accountSid != null && !accountSid.isBlank() && authToken != null && !authToken.isBlank();
		}
	}
	public record Wallet(String serviceUrl) {}
	public record Kafka(String bootstrap) {}
	public record Mail(String host, Integer port, String username, String password, String from) {
		public boolean live() {
			return host != null && !host.isBlank();
		}

		public int portOrDefault() {
			return port == null || port <= 0 ? 587 : port;
		}
	}
}
