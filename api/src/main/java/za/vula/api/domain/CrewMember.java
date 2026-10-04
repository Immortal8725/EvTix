package za.vula.api.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "crew_members")
public class CrewMember {
	@Id
	private UUID id;
	private UUID userId;
	private String roles;
	private String city;
	private String bio;
	private BigDecimal dayRate;
	private String status = "active";
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
		if (createdAt == null) createdAt = OffsetDateTime.now();
		if (status == null) status = "active";
	}
}
