package za.vula.api.domain;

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
@Table(name = "student_profiles")
public class StudentProfile {
	@Id
	private UUID userId;
	private String studentNumber;
	private String institution;
	private String uniEmail;
	private boolean emailVerified;
	private OffsetDateTime consentAt;
	private OffsetDateTime createdAt;
	private OffsetDateTime updatedAt;

	@PrePersist
	void persist() {
		if (createdAt == null) createdAt = OffsetDateTime.now();
		updatedAt = OffsetDateTime.now();
	}

	@PreUpdate
	void update() {
		updatedAt = OffsetDateTime.now();
	}
}
