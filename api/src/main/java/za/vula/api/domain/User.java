package za.vula.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "users")
public class User {
	@Id
	private UUID id;

	@Column(nullable = false, unique = true)
	private String phone;

	private String firstName;
	private String lastName;
	private String email;
	private String province;

	@Column(nullable = false)
	private String role = "buyer";

	@Column(name = "is_active")
	private boolean active = true;
	private String referralCode;
	private java.math.BigDecimal referralCredit = java.math.BigDecimal.ZERO;
	private UUID referredBy;
	private String campus;
	private String campusEmail;
	private boolean campusVerified;
	private String country = "ZA";
	private String preferredCurrency = "ZAR";
	private String city;
	private String affiliations;
	private boolean whatsappOptIn;
	private boolean cityNotices;

	@Column(nullable = false)
	private String theme = "gold";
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

	public String displayName() {
		if (firstName == null || firstName.isBlank()) {
			return "Azantix user";
		}
		return lastName == null || lastName.isBlank() ? firstName : firstName + " " + lastName;
	}
}
