package za.vula.api.domain;

import jakarta.persistence.Column;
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
@Table(name = "order_items")
public class OrderItem {
	@Id
	private UUID id;

	@Column(name = "order_id", nullable = false)
	private UUID orderId;

	private UUID ticketTypeId;
	private int quantity;
	private BigDecimal unitPrice;
	private BigDecimal totalPrice;
	private int saleQuantity;
	private BigDecimal fullUnitPrice;
	private OffsetDateTime createdAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
	}
}
