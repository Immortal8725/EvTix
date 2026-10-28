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
@Table(name = "event_sessions")
public class EventSession {
	@Id
	private UUID id;
	private UUID eventId;
	private OffsetDateTime startsAt;
	private OffsetDateTime endsAt;
	private String status = "scheduled";
	private boolean edited;
	private String note;
	private String posterUrl;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
