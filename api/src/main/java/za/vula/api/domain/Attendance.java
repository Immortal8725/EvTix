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
@Table(name = "attendance")
public class Attendance {
	@Id
	private UUID id;
	private UUID eventId;
	private UUID userId;
	private UUID ticketId;
	private UUID sessionId;
	private String method;
	private UUID staffId;
	private OffsetDateTime checkedInAt;
	private BigDecimal lat;
	private BigDecimal lng;
	@Column(name = "distance_m")
	private Integer distanceM;
	private boolean flagged;
	private String flagReason;
	private String clientId;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
		if (checkedInAt == null) checkedInAt = createdAt;
	}
}
