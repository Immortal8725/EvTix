package za.vula.api.seed;

import java.util.List;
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
 * Demo crew around Johannesburg and Pretoria for distance search. Only with VULA_DEMO=true (refused in production).
 * Idempotent: keyed on phone numbers 08370020xx.
 */
@Component
@org.springframework.core.annotation.Order(60)
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class CrewDirectorySeeder implements ApplicationListener<ApplicationReadyEvent> {
	private final UserRepo users;
	private final NamedParameterJdbcTemplate db;

	public CrewDirectorySeeder(UserRepo users, NamedParameterJdbcTemplate db) {
		this.users = users;
		this.db = db;
	}

	record Demo(String phone, String first, String last, String kind, String company, Integer team, String skills, String area,
			String city, double lat, double lng, int travel, String rate, String psira, String headline, int years, String[] portfolio) {
	}

	static final List<Demo> CREW = List.of(
			new Demo("0837002001", "Lindiwe", "Nkosi", "individual", null, null, "photographer", "Melville", "Johannesburg", -26.18, 28.01, 60, "3500.00", null,
					"Event and concert photographer. Low light is my thing.", 7, new String[] {"photo:Crowd at a Braam rooftop", "photo:Stage lights, Newtown", "photo:Backstage portraits"}),
			new Demo("0837002002", "Sipho", "Dube", "individual", null, null, "videographer,camera", "Soweto", "Johannesburg", -26.25, 27.86, 50, "4800.00", null,
					"Aftermovies and multi-camera live streams.", 9, new String[] {"video:Festival aftermovie (demo link)", "photo:Two-camera stream setup"}),
			new Demo("0837002003", "Thabo", "Mokoena", "individual", null, null, "dj", "Braamfontein", "Johannesburg", -26.19, 28.03, 80, "2500.00", null,
					"Amapiano and deep house. Own CDJs.", 6, new String[] {"mix:Sunday sundowner mix (demo link)", "photo:Live at a campus bash"}),
			new Demo("0837002004", "Shield", "Ops", "company", "Ubuntu Shield Security", 40, "security,doors,usher", "Midrand", "Johannesburg", -25.99, 28.13, 120, "950.00", "3412876",
					"PSIRA-registered guards and door teams for 50 to 5 000 guests.", 12, new String[] {}),
			new Demo("0837002005", "Naledi", "Khumalo", "individual", null, null, "makeup", "Sandton", "Johannesburg", -26.11, 28.06, 40, "1800.00", null,
					"Stage and bridal make-up. Kit includes airbrush.", 5, new String[] {"photo:Stage make-up for a fashion show", "photo:Glam for an awards night"}),
			new Demo("0837002006", "Bongani", "Zulu", "individual", null, null, "mc", "Rosebank", "Johannesburg", -26.15, 28.04, 100, "3000.00", null,
					"Bilingual MC (English and isiZulu) for galas and festivals.", 10, new String[] {"video:Gala MC reel (demo link)"}),
			new Demo("0837002007", "Sound", "Desk", "company", "Jozi Sound & Light", 12, "sound,lighting,stage", "Industria", "Johannesburg", -26.20, 27.97, 150, "8500.00", null,
					"PA hire with engineers, lighting rigs and stage crew.", 15, new String[] {"photo:Line array at an outdoor show", "photo:Lighting rig, club night"}),
			new Demo("0837002008", "Karabo", "Mahlangu", "individual", null, null, "photographer,videographer", "Hatfield", "Pretoria", -25.75, 28.24, 60, "4000.00", null,
					"Photo and video for campus and corporate events.", 4, new String[] {"photo:Tuks graduation party", "video:Corporate launch recap (demo link)"}),
			new Demo("0837002009", "Lerato", "Molefe", "individual", null, null, "dj,mc", "Centurion", "Pretoria", -25.86, 28.19, 70, "2200.00", null,
					"DJ and hype MC for weddings and year-end functions.", 8, new String[] {"mix:Wedding set highlights (demo link)"}),
			new Demo("0837002010", "Pule", "Sithole", "individual", null, null, "medic", "Pretoria Central", "Pretoria", -25.75, 28.19, 80, "2800.00", null,
					"Intermediate life support paramedic. Own response bag.", 11, new String[] {}),
			new Demo("0837002011", "Decor", "Studio", "company", "Mamelodi Décor Co.", 6, "decor", "Mamelodi", "Pretoria", -25.72, 28.39, 90, "6000.00", null,
					"Draping, florals and themed stages.", 7, new String[] {"photo:Gold and ivory gala tables", "photo:Outdoor wedding arch"}),
			new Demo("0837002012", "Mpho", "Ndlovu", "individual", null, null, "bar,usher", "Tembisa", "Johannesburg", -25.99, 28.23, 40, "800.00", null,
					"Bar and floor service. RSA-certified.", 3, new String[] {}),
			new Demo("0837002013", "Gate", "Team", "company", "Tshwane Gate Guards", 25, "security,doors", "Pretoria West", "Pretoria", -25.75, 28.15, 100, "900.00", "2987610",
					"PSIRA-registered security for campus and stadium events.", 9, new String[] {}),
			new Demo("0837002014", "Zinhle", "Mabaso", "individual", null, null, "camera,videographer", "Fourways", "Johannesburg", -26.02, 28.01, 60, "3800.00", null,
					"Camera operator for broadcasts and live streams.", 6, new String[] {"video:Live stream camera work (demo link)", "photo:Jib setup at a concert"}));

	@Override
	@Transactional
	public void onApplicationEvent(ApplicationReadyEvent event) {
		// Give the original demo crew an approximate base, if they don't have one yet.
		base("0837001001", "Braamfontein", -26.19, 28.03, null);
		base("0837001002", "Soweto", -26.25, 27.86, null);
		for (Demo d : CREW) {
			if (users.findByPhone(d.phone()).isPresent()) continue;
			User u = new User();
			u.setPhone(d.phone());
			u.setFirstName(d.first());
			u.setLastName(d.last());
			u.grantRole("crew");
			u.setRole("crew");
			u.setProvince("Gauteng");
			u.setCountry("ZA");
			u.setPreferredCurrency("ZAR");
			u.setActive(true);
			u = users.saveAndFlush(u);
			UUID crewId = db.queryForObject("INSERT INTO crew_members (user_id, roles, city, bio, day_rate, status, kind, company_name, team_size, headline, "
					+ "area, base_lat, base_lng, travel_km, psira_number, years_experience) VALUES (:u, :roles, :city, :bio, CAST(:rate AS DECIMAL), 'active', :kind, :company, "
					+ ":team, :headline, :area, :lat, :lng, :travel, :psira, :years) RETURNING id",
					new MapSqlParameterSource().addValue("u", u.getId()).addValue("roles", d.skills()).addValue("city", d.city())
							.addValue("bio", d.headline()).addValue("rate", d.rate()).addValue("kind", d.kind()).addValue("company", d.company())
							.addValue("team", d.team()).addValue("headline", d.headline()).addValue("area", d.area()).addValue("lat", d.lat())
							.addValue("lng", d.lng()).addValue("travel", d.travel()).addValue("psira", d.psira()).addValue("years", d.years()),
					UUID.class);
			int i = 0;
			for (String item : d.portfolio()) {
				String[] kv = item.split(":", 2);
				String url = "photo".equals(kv[0]) ? "https://picsum.photos/seed/azantix-" + d.phone() + "-" + (i++) + "/1200/800"
						: "https://azantix.co.za/demo/portfolio/" + d.phone() + "-" + (i++);
				db.update("INSERT INTO crew_portfolio (crew_id, kind, url, caption) VALUES (:c, :k, :url, :cap)",
						new MapSqlParameterSource().addValue("c", crewId).addValue("k", kv[0]).addValue("url", url).addValue("cap", kv[1]));
			}
		}
	}

	private void base(String phone, String area, double lat, double lng, Object unused) {
		users.findByPhone(phone).ifPresent(u -> db.update("UPDATE crew_members SET area = COALESCE(area, :a), base_lat = COALESCE(base_lat, :lat), "
				+ "base_lng = COALESCE(base_lng, :lng) WHERE user_id = :u",
				new MapSqlParameterSource().addValue("a", area).addValue("lat", lat).addValue("lng", lng).addValue("u", u.getId())));
	}
}
