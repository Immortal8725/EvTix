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
@Table(name = "resale_listings")
public class ResaleListing {
	@Id
	private UUID id;
	private UUID ticketId;
	private UUID sellerId;
	private UUID eventId;
	private UUID ticketTypeId;
	private BigDecimal faceValue;
	private BigDecimal askingPrice;
	private String status = "listed";
	private UUID buyerId;
	private UUID newTicketId;
	private OffsetDateTime createdAt;
	private OffsetDateTime soldAt;
	/** First dibs: the next person on the waiting list may buy before anyone else until reservedUntil. */
	private UUID reservedFor;
	private OffsetDateTime reservedUntil;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		if (createdAt == null) {
			createdAt = OffsetDateTime.now();
		}
	}
}
