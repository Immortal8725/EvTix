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
@Table(name = "group_booking_members")
public class GroupMember {
	@Id
	private UUID id;
	private UUID groupBookingId;
	private UUID userId;
	private String invitedPhone;
	private UUID ticketId;
	private UUID orderId;
	private String status = "invited";
	private OffsetDateTime paymentWindowEnd;
	private OffsetDateTime circleOfferUntil;
	private OffsetDateTime releasedAt;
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
