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

	/** The ACTIVE role. Every server check reads this; it must always be one of {@link #roles}. */
	@Column(nullable = false)
	private String role = "buyer";

	/** Granted roles, comma-separated. See {@link za.vula.api.security.RoleGrants}. */
	@Column(nullable = false)
	private String roles = "buyer";

	private OffsetDateTime registeredAt;
	private String idNumberEnc;
	private String idNumberHint;
	private String passcodeHash;
	private int passcodeFailures;
	private OffsetDateTime passcodeLockedUntil;

	@Column(name = "is_active")
	private boolean active = true;
	private String referralCode;
	private java.math.BigDecimal referralCredit = java.math.BigDecimal.ZERO;
	private UUID referredBy;
	private String campus;
	private String campusEmail;
	/** Lost-phone entry: "sa_id" or "passport". Only an HMAC of the number and its last 4 are kept. */
	private String idDocKind;
	private String idDocHash;
	private String idDocLast4;
	private java.time.OffsetDateTime idDocConsentAt;
	private String backupCodeHash;
	private java.time.OffsetDateTime backupCodeSetAt;
	private boolean campusVerified;
	private String country = "ZA";
	private String preferredCurrency = "ZAR";
	private String city;
	private String affiliations;
	private boolean whatsappOptIn;
	private boolean cityNotices;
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

	/**
	 * Switches the ACTIVE role. Only a granted role can be made active; granting is a super admin
	 * action (see RoleService). Buyer is always granted.
	 */
	public void setRole(String role) {
		this.role = za.vula.api.security.RoleGrants.requireGranted(this.roles, role);
	}

	/** Super admin (RoleService) and demo seeders only. */
	public void grantRole(String role) {
		this.roles = za.vula.api.security.RoleGrants.grant(this.roles, role);
	}

	/** Super admin (RoleService) only. If the active role is revoked the user drops back to buyer. */
	public void revokeRole(String role) {
		this.roles = za.vula.api.security.RoleGrants.revoke(this.roles, role);
		if (!grantedRoles().contains(this.role)) {
			this.role = "buyer";
		}
	}

	public java.util.List<String> grantedRoles() {
		return za.vula.api.security.RoleGrants.split(roles);
	}

	public boolean isRegistered() {
		return registeredAt != null;
	}

	public String displayName() {
		if (firstName == null || firstName.isBlank()) {
			return "Azantix user";
		}
		return lastName == null || lastName.isBlank() ? firstName : firstName + " " + lastName;
	}
}
