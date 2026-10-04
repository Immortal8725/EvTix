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
@Table(name = "campus_codes")
public class CampusCode {
	@Id
	private UUID id;
	private UUID userId;
	private String email;
	private String codeHash;
	private int attempts;
	private OffsetDateTime expiresAt;
	private boolean used;
	@Column(nullable = false)
	private OffsetDateTime createdAt;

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
