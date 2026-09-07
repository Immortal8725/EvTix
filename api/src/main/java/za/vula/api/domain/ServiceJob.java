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
@Table(name = "service_jobs")
public class ServiceJob {
	@Id
	private UUID id;
	private UUID organizerId;
	private UUID eventId;
	private String title;
	private String trade;
	private BigDecimal budget;
	private String description;
	private String status = "open";
	private UUID awardedBidId;
	private BigDecimal escrowAmount = BigDecimal.ZERO;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
