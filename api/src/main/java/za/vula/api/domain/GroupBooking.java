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
@Table(name = "group_bookings")
public class GroupBooking {
	@Id
	private UUID id;
	private UUID leaderUserId;
	private UUID eventId;
	private UUID ticketTypeId;
	private int totalTickets;
	private String status = "open";
	private OffsetDateTime paymentDeadline;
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
}
