package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "orders")
public class Order {
	@Id
	private UUID id;

	@Column(name = "user_id", nullable = false)
	private UUID userId;

	@Column(name = "event_id", nullable = false)
	private UUID eventId;

	private UUID groupBookingId;
	private String status = "held";
	private BigDecimal subtotal;
	private BigDecimal platformFee;
	private BigDecimal total;
	private String paymentMethod;
	private String paymentProviderRef;
	private OffsetDateTime paymentCompletedAt;
	private OffsetDateTime holdExpiresAt;
	private BigDecimal discountAmount = BigDecimal.ZERO;
	private UUID promoCodeId;
	private BigDecimal saleSavings = BigDecimal.ZERO;
	/** Which discount won: "sale" or "promo" (the bigger one). */
	private String discountSource;
	private String referralCode;
	private BigDecimal creditApplied = BigDecimal.ZERO;
	private BigDecimal rightsLevy = BigDecimal.ZERO;
	private BigDecimal addonsTotal = BigDecimal.ZERO;
	private String currency = "ZAR";
	private BigDecimal fxRate = BigDecimal.ONE;
	private String channel = "online";
	private UUID doorStaffId;
	private String doorTender;
	private String buyerName;
	private UUID resaleListingId;
	private String trackingCode;
	private OffsetDateTime createdAt;
	private OffsetDateTime updatedAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
		updatedAt = createdAt;
	}

	@PreUpdate
	void touch() {
		updatedAt = OffsetDateTime.now();
	}
}
