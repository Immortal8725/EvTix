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
@Table(name = "refunds")
public class Refund {
	@Id
	private UUID id;
	private UUID orderId;
	private UUID ticketId;
	private UUID requestedBy;
	private String reason;
	private String status = "pending";
	private BigDecimal amount;
	private OffsetDateTime processedAt;
	private String kind = "request";
	private BigDecimal creditAmount = BigDecimal.ZERO;
	private OffsetDateTime expectedBy;
	private OffsetDateTime paidAt;
	private String reference;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
	}
}
