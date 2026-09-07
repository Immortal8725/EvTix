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
@Table(name = "service_milestones")
public class ServiceMilestone {
	@Id
	private UUID id;
	private UUID jobId;
	private String title;
	private BigDecimal amount;
	private String status = "pending";
	private OffsetDateTime createdAt;
	private OffsetDateTime releasedAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
