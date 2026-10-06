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
@Table(name = "memory_posts")
public class MemoryPost {
	@Id
	private UUID id;
	private UUID eventId;
	private UUID userId;
	private String caption;
	private String imageUrl;
	private String status = "approved";
	private boolean consent;
	private String displayLabel;
	private byte[] imageBytes;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
