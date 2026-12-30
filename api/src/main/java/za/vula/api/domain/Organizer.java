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
@Table(name = "organizers")
public class Organizer {
	@Id
	private UUID id;

	@Column(name = "user_id", nullable = false)
	private UUID userId;

	private String businessName;
	private String slug;
	private String businessType;
	private String cipcNumber;
	private String bankName;
	private String bankAccountLast4;
	private String bankAccountHolder;
	private String bankBranchCode;
	private String contactEmail;
	private String status = "pending_review";
	private String rejectionReason;
	private OffsetDateTime approvedAt;
	private String payoutPreference = "fast_24h";
	private int totalEvents;
	private BigDecimal totalRevenue = BigDecimal.ZERO;
	/** Admin-controlled Verified badge (V85). */
	@Column(name = "is_verified", nullable = false)
	private boolean verified;

	@Column(name = "verified_at")
	private OffsetDateTime verifiedAt;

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

	public boolean isApproved() {
		return "approved".equalsIgnoreCase(status);
	}
}
