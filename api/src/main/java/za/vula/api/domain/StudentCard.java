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
@Table(name = "student_cards")
public class StudentCard {
	@Id
	private UUID id;
	private UUID userId;
	private String cardHash;
	private String kind;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
	}
}
