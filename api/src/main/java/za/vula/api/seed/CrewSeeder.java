package za.vula.api.seed;

import java.math.BigDecimal;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.domain.CrewMember;
import za.vula.api.domain.CrewNeed;
import za.vula.api.domain.CrewResponse;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.CrewMemberRepo;
import za.vula.api.repo.CrewNeedRepo;
import za.vula.api.repo.CrewResponseRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.UserRepo;

@Component
@org.springframework.core.annotation.Order(50)
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class CrewSeeder implements ApplicationListener<ApplicationReadyEvent> {
	private final UserRepo users;
	private final OrganizerRepo organizers;
	private final EventRepo events;
	private final CrewMemberRepo members;
	private final CrewNeedRepo needs;
	private final CrewResponseRepo responses;

	public CrewSeeder(UserRepo users, OrganizerRepo organizers, EventRepo events, CrewMemberRepo members,
			CrewNeedRepo needs, CrewResponseRepo responses) {
		this.users = users;
		this.organizers = organizers;
		this.events = events;
		this.members = members;
		this.needs = needs;
		this.responses = responses;
	}

	@Override
	@Transactional
	public void onApplicationEvent(ApplicationReadyEvent event) {
		User thandiwe = crewUser("0837001001", "Thandiwe", "Maseko", "Gauteng");
		User kagiso = crewUser("0837001002", "Kagiso", "Molefe", "Gauteng");
		User fatima = crewUser("0837001003", "Fatima", "Essop", "Western Cape");
		if (members.count() == 0) {
			member(thandiwe, "sound,lighting", "Johannesburg", "1800.00", "FOH for Braam nights. Spare DI in the boot.");
			member(kagiso, "security,doors", "Soweto", "950.00", "Door lead. Six years on festival gates.");
			member(fatima, "bar", "Cape Town", "800.00", "Speed rail, stock count, and a calm close.");
		}
		if (needs.count() > 0) {
			return;
		}
		var nomsa = users.findByPhone("0821111111").orElse(null);
		if (nomsa == null) {
			return;
		}
		var org = organizers.findByUserId(nomsa.getId()).orElse(null);
		Event amapiano = events.findAll().stream().filter(e -> e.getTitle() != null && e.getTitle().startsWith("Amapiano")).findFirst().orElse(null);
		if (org == null || amapiano == null) {
			return;
		}
		CrewMember door = members.findByUserId(kagiso.getId()).orElseThrow();
		CrewNeed security = need(org.getId(), amapiano.getId(), "security", "doors", 4, "900.00",
				"Four on the doors from 18:00 until the street clears.");
		CrewNeed sound = need(org.getId(), amapiano.getId(), "sound", "load-in", 1, "2200.00",
				"FOH for load-in at 14:00. Generator-safe.");
		respond(security.getId(), door.getId(), "interest", null, "I can lead the door team.");
		respond(sound.getId(), members.findByUserId(thandiwe.getId()).orElseThrow().getId(), "bid", new BigDecimal("2000.00"),
				"I'll bring a spare DI and stay through soundcheck.");
	}

	private User crewUser(String phone, String first, String last, String province) {
		return users.findByPhone(phone).orElseGet(() -> {
			User user = new User();
			user.setPhone(phone);
			user.setFirstName(first);
			user.setLastName(last);
			user.grantRole("crew");
			user.setRole("crew");
			user.setProvince(province);
			user.setCountry("ZA");
			user.setPreferredCurrency("ZAR");
			user.setActive(true);
			return users.save(user);
		});
	}

	private CrewMember member(User user, String roles, String city, String dayRate, String bio) {
		return members.findByUserId(user.getId()).orElseGet(() -> {
			CrewMember member = new CrewMember();
			member.setUserId(user.getId());
			member.setRoles(roles);
			member.setCity(city);
			member.setDayRate(new BigDecimal(dayRate));
			member.setBio(bio);
			member.setStatus("active");
			return members.save(member);
		});
	}

	private CrewNeed need(java.util.UUID organizerId, java.util.UUID eventId, String role, String shift, int headcount, String rate, String note) {
		CrewNeed need = new CrewNeed();
		need.setOrganizerId(organizerId);
		need.setEventId(eventId);
		need.setRole(role);
		need.setShift(shift);
		need.setHeadcount(headcount);
		need.setRate(new BigDecimal(rate));
		need.setNote(note);
		need.setStatus("open");
		return needs.save(need);
	}

	private void respond(java.util.UUID needId, java.util.UUID crewId, String kind, BigDecimal amount, String note) {
		CrewResponse response = new CrewResponse();
		response.setNeedId(needId);
		response.setCrewId(crewId);
		response.setKind(kind);
		response.setAmount(amount);
		response.setNote(note);
		response.setStatus("open");
		responses.save(response);
	}
}
