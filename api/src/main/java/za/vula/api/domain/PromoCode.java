package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "promo_codes")
public class PromoCode {
	@Id
	private UUID id;
	private UUID organizerId;
	private UUID eventId;
	private String code;
	private String discountType;
	private BigDecimal value;
	private Integer maxRedemptions;
	private int redemptionCount;
	private BigDecimal minSubtotal = BigDecimal.ZERO;
	private OffsetDateTime expiresAt;

	@Column(name = "is_active")
	private boolean active = true;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		if (createdAt == null) {
			createdAt = OffsetDateTime.now();
		}
		if (code != null) {
			code = code.trim().toUpperCase();
		}
	}
}
