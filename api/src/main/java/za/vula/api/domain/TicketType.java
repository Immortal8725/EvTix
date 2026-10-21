package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "ticket_types")
public class TicketType {
	@Id
	private UUID id;

	@Column(name = "event_id", nullable = false)
	private UUID eventId;

	private String name;
	private BigDecimal price;
	private int quantityTotal;
	private int quantityAvailable;
	private int quantityHeld;
	private int quantitySold;
	private OffsetDateTime saleStart;
	private OffsetDateTime saleEnd;
	private String description;
	private int maxPerOrder = 10;
	private int sortOrder;
	@Column(name = "is_active")
	private boolean active = true;
	private boolean studentOnly;
	private BigDecimal suggestedPrice;
	/** "percent" or "fixed" while a sale is set, otherwise null. */
	private String saleType;
	private BigDecimal saleValue;
	private OffsetDateTime saleStartsAt;
	private OffsetDateTime saleEndsAt;
	/** Optional: only the first N tickets go at the sale price. */
	private Integer saleCap;
	private int saleUsed;
	private OffsetDateTime createdAt;
	private OffsetDateTime updatedAt;

	@PrePersist
	void persist() {
		if (id == null) {
			id = UUID.randomUUID();
		}
		createdAt = OffsetDateTime.now();
		updatedAt = createdAt;
	}

	@PreUpdate
	void touch() {
		updatedAt = OffsetDateTime.now();
	}
}
