package za.vula.api.domain;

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
@Table(name = "order_addons")
public class OrderAddon {
	@Id
	private UUID id;
	private UUID orderId;
	private UUID drinkItemId;
	private String name;
	private int quantity;
	private BigDecimal unitPrice;

	@PrePersist
	void persist() {
		if (id == null) id = UUID.randomUUID();
	}
}
