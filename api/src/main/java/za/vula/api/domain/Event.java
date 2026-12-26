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
@Table(name = "events")
public class Event {
	@Id
	private UUID id;

	@Column(name = "organizer_id", nullable = false)
	private UUID organizerId;

	private String title;
	private String slug;
	private String description;
	private String category;
	private String bannerImageUrl;
	private OffsetDateTime startDateTime;
	private OffsetDateTime saleNotifiedAt;
	private OffsetDateTime endDateTime;
	private String venueName;
	private String venueAddress;
	private String city;
	private BigDecimal lat;
	private BigDecimal lng;
	/** pin (an organiser dropped it) | geocoded (found from the venue by a backfill) | null (no point). */
	private String geoSource;
	private String geoNote;
	/** Optional Google Maps share link saved by the organiser (V83). */
	@Column(name = "maps_url")
	private String mapsUrl;
	private String ageRestriction = "none";
	private String status = "draft";
	private int totalCapacity;
	private boolean feeAbsorbed;
	private String refundPolicy;
	@Column(name = "is_sold_out")
	private boolean soldOut;
	private OffsetDateTime publishedAt;
	private String country = "ZA";
	private String currency = "ZAR";
	private String community;
	private String campus;
	private String venueSlug;
	private boolean musicRights;
	/** Shown in the home-page hero. Only a super admin can set these. */
	private boolean featured;
	private OffsetDateTime featuredUntil;
	private int featuredRank;
	private boolean studentGated;
	/** Campus register: a claimed free ticket is the RSVP and a check-in marks attendance. */
	private boolean attendanceRegister;
	@Column(name = "attendance_radius_m")
	private int attendanceRadiusM = 300;
	/** Self check-in (screen QR, NFC sticker). Null = default: on for free events, off for paid events. */
	@jakarta.persistence.Column(name = "self_checkin")
	private Boolean selfCheckin;
	/** none | daily | weekly | dates */
	private String repeatRule = "none";
	private java.time.LocalDate repeatUntil;
	private String repeatDates;
	private boolean whiteLabel;
	/** Planner JSON for the stage marker: {x, y, w, label}. */
	private String seatStage;
	private String activity;
	private boolean queueEnabled;
	private OffsetDateTime queueStartsAt;
	private int queueBatchSize = 25;
	private int queueBatchSeconds = 60;
	/** Scheduled "big on-sale": a waiting room opens roomOpensMinutes before onsaleAt and admits admitPerMinute people. */
	@jakarta.persistence.Column(name = "big_onsale")
	private boolean bigOnsale;
	private OffsetDateTime onsaleAt;
	private int roomOpensMinutes = 20;
	private int admitPerMinute = 300;
	private java.math.BigDecimal hotScore;
	private OffsetDateTime hotFlaggedAt;
	private OffsetDateTime prewarmedAt;
	private OffsetDateTime scaledUpAt;
	private OffsetDateTime scaledDownAt;
	private long pageViews;
	private Integer sealHoursBefore;
	private OffsetDateTime cancelledAt;
	private String cancelReason;
	/** Original start when the organiser moved the date; buyers may then take a full refund until refundWindowUntil. */
	private OffsetDateTime postponedFrom;
	private OffsetDateTime postponedAt;
	private OffsetDateTime refundWindowUntil;
	/** Fan resale ceiling above face value, in percent. 0 = face value only (the default); never more than 10. */
	private java.math.BigDecimal resaleMaxMarkupPct = java.math.BigDecimal.ZERO;
	/** azantix (we sell the tickets) | external (sold elsewhere) | drop_in (no tickets). */
	@Column(name = "listing_type", nullable = false)
	private String listingType = "azantix";
	/** External listings only: the official seller's https link, the button label and where the details came from. */
	private String externalTicketUrl;
	private String externalTicketLabel;
	private String externalSourceNote;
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
