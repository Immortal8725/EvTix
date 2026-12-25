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
	/** Where tapping the notification should take the user (engagement notifications). */
	@Column(length = 400)
	private String link;
	private UUID actorUserId;
	private String dedupeKey;
	/** Null while unread (only engagement notifications start unread). */
	private OffsetDateTime readAt;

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
