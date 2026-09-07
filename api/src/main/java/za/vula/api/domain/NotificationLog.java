package za.vula.api.domain;

import jakarta.persistence.Column;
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
@Table(name = "notification_logs")
public class NotificationLog {
	@Id
	private UUID id;
	private UUID userId;
	private String channel;
	private String template;
	private String recipient;
	@Column(columnDefinition = "text")
	private String body;
	private String status = "sent";
	private OffsetDateTime sentAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		if (sentAt == null) {
			sentAt = OffsetDateTime.now();
		}
	}
}
