package za.vula.api.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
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
@Table(name = "staff")
public class Staff {
	@Id
	private UUID id;
	private UUID organizerId;
	private UUID eventId;
	private UUID userId;
	private String phone;
	@JsonIgnore
	private String pinHash;
	private String role = "scanner";
	private String gate;
	private OffsetDateTime validFrom;
	private OffsetDateTime validUntil;
	@Column(name = "is_active")
	private boolean active = true;
	private int scanCount;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
	}
}
