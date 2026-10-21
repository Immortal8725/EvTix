package za.vula.api.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "marketing_consents")
@Getter
@Setter
public class MarketingConsent {
	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	private UUID id;
	private UUID userId;
	/** Null means Azantix itself, which needs its own separate opt-in. */
	private UUID organizerId;
	private String channel = "whatsapp";
	private String status;
	private String source;
	private String wording;
	private OffsetDateTime createdAt = OffsetDateTime.now();
	private OffsetDateTime updatedAt = OffsetDateTime.now();
}
