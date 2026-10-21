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
@Table(name = "ticket_transfers")
public class TicketTransfer {
	@Id
	private UUID id;
	private UUID ticketId;
	private UUID fromUserId;
	private String token;
	private String status = "open";
	private UUID claimedBy;
	private OffsetDateTime claimedAt;
	private String toPhone;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
