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
@Table(name = "seat_sections")
public class SeatSection {
	@Id
	private UUID id;
	private UUID eventId;
	private String name;
	private BigDecimal price;
	private String colour = "#e4b93b";
	private int sortOrder;
	private UUID ticketTypeId;
	/** Planner JSON: {x, y, aisles: [seat numbers an aisle follows]}. */
	private String layout;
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
