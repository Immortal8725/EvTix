package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "drink_items")
public class DrinkItem {
	@Id
	private UUID id;
	private UUID eventId;
	private String name;
	private BigDecimal price;
	@Column(name = "is_active")
	private boolean active = true;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
	}
}
