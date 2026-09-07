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
@Table(name = "scan_logs")
public class ScanLog {
	@Id
	private UUID id;
	private UUID ticketId;
	private UUID staffId;
	private UUID eventId;
	private String gate;
	private String scanMethod = "qr";
	private String result;
	private String invalidReason;
	private String deviceId;
	private OffsetDateTime scannedAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		if (scannedAt == null) {
			scannedAt = OffsetDateTime.now();
		}
	}
}
