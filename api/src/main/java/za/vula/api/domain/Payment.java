package za.vula.api.domain;

import jakarta.persistence.Column;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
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
@Table(name = "payments")
public class Payment {
	@Id
	private UUID id;
	private UUID orderId;
	private String provider;
	private String providerRef;
	private BigDecimal amount;
	private String currency = "ZAR";
	private String status = "initiated";
	private String failureReason;
	@JdbcTypeCode(SqlTypes.JSON)
	@Column(columnDefinition = "jsonb")
	private String webhookPayload;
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
}
