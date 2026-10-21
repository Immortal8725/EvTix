package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "tickets")
public class Ticket {
	@Id
	private UUID id;

	private UUID orderId;
	private UUID orderItemId;
	private UUID ticketTypeId;
	private UUID eventId;
	private UUID userId;
	private String bookingReference;
	private String status = "valid";
	private String qrSeed;
	private int scanCount;
	private OffsetDateTime lastScannedAt;
	private String lastScannedGate;
	private UUID transferredFrom;
	private String nfcUid;
	private OffsetDateTime unsealsAt;
	private UUID seatId;
	private String seatLabel;
	private String holderName;
	/** Set once the holder's app or web ticket has the rotating key; from then on static codes (screenshots) are refused. */
	private boolean rotatingQr;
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

	@PreUpdate
	void touch() {
		updatedAt = OffsetDateTime.now();
	}
}
