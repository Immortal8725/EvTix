package za.vula.api.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "seats")
public class Seat {
	@Id
	private UUID id;
	private UUID sectionId;
	private UUID eventId;
	private String rowLabel;
	private int seatNumber;
	private String status = "available";
	private UUID holdOrderId;
	private OffsetDateTime holdExpiresAt;
	private UUID ticketId;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
	}
}
