package za.vula.api.domain;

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
@Table(name = "payouts")
public class Payout {
	@Id
	private UUID id;
	private UUID organizerId;
	private UUID eventId;
	private BigDecimal amount;
	private String status = "pending";
	private OffsetDateTime scheduledFor;
	private OffsetDateTime paidAt;
	private BigDecimal reservedAmount = BigDecimal.ZERO;
	private OffsetDateTime reservedUntil;
	private String kind = "sale";
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
	}
}
