package za.vula.api.seed;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;

/**
 * Demo vendors, briefs, bids and one awarded job with milestones. Only with VULA_DEMO=true (refused in production).
 * Idempotent: keyed on phone numbers 08380030xx.
 */
@Component
@org.springframework.core.annotation.Order(61)
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class VendorPortalSeeder implements ApplicationListener<ApplicationReadyEvent> {
	private final UserRepo users;
	private final NamedParameterJdbcTemplate db;

	public VendorPortalSeeder(UserRepo users, NamedParameterJdbcTemplate db) {
		this.users = users;
		this.db = db;
	}

	record Demo(String phone, String first, String last, String name, String trade, String area, String city, int team, String about) {
	}

	static final List<Demo> VENDORS = List.of(
			new Demo("0838003001", "Kagiso", "Moloi", "Kasi Power Hire", "power", "Germiston", "Johannesburg", 8,
					"Silent generators from 20 to 500 kVA, with a technician on site."),
			new Demo("0838003002", "Refilwe", "Maseko", "Tshwane Tents & Loos", "toilets", "Rosslyn", "Pretoria", 15,
					"Mobile toilets, VIP trailers and stretch tents. Serviced during the event."),
			new Demo("0838003003", "Ayanda", "Cele", "Ubuntu Shield Events", "security", "Midrand", "Johannesburg", 60,
					"PSIRA-registered security company. Access control, crowd control, cash escorts."));

	@Override
	@Transactional
	public void onApplicationEvent(ApplicationReadyEvent event) {
		// The original demo vendor (Braam Sound Co-op) was created as a buyer by an earlier seeder; give it the vendor role.
		users.findByPhone("0825555555").ifPresent(u -> {
			if (!u.grantedRoles().contains("vendor")) {
				u.grantRole("vendor");
				u.setRole("vendor");
				users.saveAndFlush(u);
			}
		});
		var org = db.queryForList("SELECT o.id FROM organizers o JOIN users u ON u.id = o.user_id WHERE u.phone = '0821111111'", Map.of());
		if (org.isEmpty()) return;
		UUID orgId = (UUID) org.get(0).get("id");
		awardedDemo(orgId);
		if (users.findByPhone(VENDORS.get(0).phone()).isPresent()) return;
		UUID[] ids = new UUID[VENDORS.size()];
		for (int i = 0; i < VENDORS.size(); i++) {
			Demo d = VENDORS.get(i);
			User u = new User();
			u.setPhone(d.phone());
			u.setFirstName(d.first());
			u.setLastName(d.last());
			u.grantRole("vendor");
			u.setRole("vendor");
			u.setProvince("Gauteng");
			u.setCountry("ZA");
			u.setActive(true);
			u = users.saveAndFlush(u);
			ids[i] = UUID.randomUUID();
			db.update("INSERT INTO service_vendors (id, user_id, trade, business_name, city, area, team_size, about, verified, created_at) "
					+ "VALUES (:id, :u, :t, :n, :c, :a, :team, :about, true, NOW())", new MapSqlParameterSource("id", ids[i]).addValue("u", u.getId())
					.addValue("t", d.trade()).addValue("n", d.name()).addValue("c", d.city()).addValue("a", d.area()).addValue("team", d.team())
					.addValue("about", d.about()));
		}
		UUID jazz = eventLike(orgId, "Amapiano%");
		UUID gospel = eventLike(orgId, "Soweto%");
		UUID security = brief(orgId, jazz, "Perimeter and gate security", "security", "24000",
				"12 guards for two gates and the perimeter, 18:00 to 03:00. PSIRA registration required.", "open");
		bid(security, ids[2], "21500", "12 guards plus a supervisor and radios.", "submitted");
		UUID power = brief(orgId, jazz, "100 kVA silent generator", "power", "9000",
				"Silent unit for the stage and food stalls, with fuel for 10 hours.", "open");
		bid(power, ids[0], "8200", "100 kVA silent unit, fuel included, technician on site.", "submitted");
		brief(orgId, gospel, "20 mobile toilets", "toilets", "14000",
				"Including 2 accessible units and servicing during the show.", "open");
	}

	/** One awarded job for the original demo vendor (Braam Sound Co-op), half released. Runs once that vendor exists. */
	private void awardedDemo(UUID orgId) {
		Integer done = db.queryForObject("SELECT COUNT(*) FROM service_jobs WHERE title = 'Stage monitors and choir mics'", Map.of(), Integer.class);
		if (done != null && done > 0) return;
		UUID gospel = eventLike(orgId, "Soweto%");
		var braam = db.queryForList("SELECT v.id FROM service_vendors v JOIN users u ON u.id = v.user_id WHERE u.phone = '0825555555'", Map.of());
		if (!braam.isEmpty()) {
			UUID job = brief(orgId, gospel, "Stage monitors and choir mics", "sound", "12000",
					"Eight monitor wedges and 12 choir mics. Sound check 14:00.", "awarded");
			UUID b = bid(job, (UUID) braam.get(0).get("id"), "11000", "Includes a monitor engineer.", "awarded");
			db.update("UPDATE service_jobs SET awarded_bid_id = :b, escrow_amount = 5500 WHERE id = :j", new MapSqlParameterSource("b", b).addValue("j", job));
			db.update("INSERT INTO service_milestones (id, job_id, title, amount, status, created_at, released_at) VALUES "
					+ "(:a, :j, 'Load-in', 5500, 'released', NOW() - INTERVAL '1 minute', NOW()), (:c, :j, 'Doors / show', 5500, 'pending', NOW(), NULL)",
					new MapSqlParameterSource("a", UUID.randomUUID()).addValue("c", UUID.randomUUID()).addValue("j", job));
		}
	}

	private UUID eventLike(UUID orgId, String pattern) {
		var r = db.queryForList("SELECT id FROM events WHERE organizer_id = :o AND title LIKE :p ORDER BY start_date_time LIMIT 1",
				new MapSqlParameterSource("o", orgId).addValue("p", pattern));
		return r.isEmpty() ? null : (UUID) r.get(0).get("id");
	}

	private UUID brief(UUID orgId, UUID eventId, String title, String trade, String budget, String desc, String status) {
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO service_jobs (id, organizer_id, event_id, title, trade, budget, description, status, created_at) "
				+ "VALUES (:id, :o, :e, :t, :tr, :b, :d, :s, NOW())", new MapSqlParameterSource("id", id).addValue("o", orgId).addValue("e", eventId)
				.addValue("t", title).addValue("tr", trade).addValue("b", new BigDecimal(budget)).addValue("d", desc).addValue("s", status));
		return id;
	}

	private UUID bid(UUID job, UUID vendor, String amount, String note, String status) {
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO service_bids (id, job_id, vendor_id, amount, note, status, created_at) VALUES (:id, :j, :v, :a, :n, :s, NOW())",
				new MapSqlParameterSource("id", id).addValue("j", job).addValue("v", vendor).addValue("a", new BigDecimal(amount))
						.addValue("n", note).addValue("s", status));
		return id;
	}
}
