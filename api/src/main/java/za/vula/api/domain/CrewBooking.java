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
@Table(name = "crew_bookings")
public class CrewBooking {
	@Id
	private UUID id;
	private UUID organizerId;
	private UUID eventId;
	private UUID crewId;
	private UUID needId;
	private UUID responseId;
	private String role;
	private String shift;
	private BigDecimal rate;
	private String source;
	private String status = "booked";
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
		if (status == null) status = "booked";
	}
}
