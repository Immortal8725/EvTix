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
@Table(name = "drop_queue_entries")
public class DropQueueEntry {
	@Id
	private UUID id;
	private UUID eventId;
	private UUID userId;
	private int position;
	private String status = "waiting";
	private OffsetDateTime joinedAt;
	private OffsetDateTime admittedAt;
	private OffsetDateTime admitExpiresAt;
	/** Joined before the release: placed in random (lottery) order, not first-come. */
	private boolean early;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		if (joinedAt == null) {
			joinedAt = OffsetDateTime.now();
		}
	}
}
