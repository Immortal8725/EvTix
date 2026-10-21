package za.vula.api.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "ops_alerts")
@Getter
@Setter
public class OpsAlert {
	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	private UUID id;
	private String kind;
	private String level;
	private String message;
	private BigDecimal value;
	private BigDecimal threshold;
	private UUID eventId;
	private OffsetDateTime createdAt = OffsetDateTime.now();
}
