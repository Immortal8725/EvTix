package za.vula.api.service;

import za.vula.api.security.AccessPolicy;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.CrewRules;
import za.vula.api.domain.CrewBooking;
import za.vula.api.domain.CrewMember;
import za.vula.api.domain.CrewNeed;
import za.vula.api.domain.CrewResponse;
import za.vula.api.domain.Event;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.User;
import za.vula.api.repo.CrewBookingRepo;
import za.vula.api.repo.CrewMemberRepo;
import za.vula.api.repo.CrewNeedRepo;
import za.vula.api.repo.CrewResponseRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AuthUser;

@Service
public class CrewService {
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.RoleService roleService;
	private final CrewMemberRepo members;
	private final CrewNeedRepo needs;
	private final CrewResponseRepo responses;
	private final CrewBookingRepo bookings;
	private final EventRepo events;
	private final OrganizerRepo organizers;
	private final UserRepo users;
	private final AuthService auth;
	private final NotifyService notify;

	public CrewService(CrewMemberRepo members, CrewNeedRepo needs, CrewResponseRepo responses, CrewBookingRepo bookings,
			EventRepo events, OrganizerRepo organizers, UserRepo users, AuthService auth, NotifyService notify) {
		this.members = members;
		this.needs = needs;
		this.responses = responses;
		this.bookings = bookings;
		this.events = events;
		this.organizers = organizers;
		this.users = users;
		this.auth = auth;
		this.notify = notify;
	}

	public List<Map<String, Object>> roster(String role) {
		String wanted = role == null || role.isBlank() ? null : CrewRules.role(role);
		List<Map<String, Object>> rows = new ArrayList<>();
		for (CrewMember member : members.findByStatusOrderByCreatedAtDesc("active")) {
			if (wanted == null || CrewRules.splitRoles(member.getRoles()).contains(wanted)) {
				rows.add(memberView(member));
			}
		}
		return rows;
	}

	public List<Map<String, Object>> openNeeds(String role) {
		String wanted = role == null || role.isBlank() ? null : CrewRules.role(role);
		List<Map<String, Object>> rows = new ArrayList<>();
		for (CrewNeed need : needs.findByStatusOrderByCreatedAtDesc("open")) {
			if (wanted == null || need.getRole().equals(wanted)) {
				rows.add(needCard(need));
			}
		}
		return rows;
	}

	public Map<String, Object> needDetail(UUID id) {
		CrewNeed need = needs.findById(id).orElseThrow(() -> ApiException.notFound("Call not found"));
		Map<String, Object> view = needCard(need);
		view.put("responses", responses.findByNeedIdOrderByCreatedAtAsc(id).stream().map(this::responseView).toList());
		return view;
	}

	public Map<String, Object> me(User user) {
		CrewRules.rejectGate(AuthUser.current().isStaff());
		CrewMember member = members.findByUserId(user.getId())
				.orElseThrow(() -> ApiException.notFound("You are not on the Azantix roster"));
		Map<String, Object> view = new HashMap<>();
		view.put("crew", memberView(member));
		view.put("responses", responses.findByCrewIdOrderByCreatedAtDesc(member.getId()).stream().map(this::responseView).toList());
		view.put("bookings", bookings.findByCrewIdOrderByCreatedAtDesc(member.getId()).stream().map(this::bookingView).toList());
		return view;
	}

	@Transactional
	public Map<String, Object> register(User user, Map<String, Object> body) {
		CrewRules.rejectGate(AuthUser.current().isStaff());
		if (members.findByUserId(user.getId()).isPresent()) {
			throw ApiException.conflict("You are already on the Azantix roster");
		}
		List<String> roles = CrewRules.rolesOf(body.get("roles") != null ? body.get("roles") : body.get("role"));
		Object cityRaw = body.get("city");
		if (cityRaw == null || cityRaw.toString().isBlank()) {
			cityRaw = user.getProvince();
		}
		String firstName = CrewRules.personName(body.get("firstName") != null ? body.get("firstName") : user.getFirstName());
		String lastName = body.get("lastName") != null && !body.get("lastName").toString().isBlank()
				? CrewRules.personName(body.get("lastName")) : null;
		String city = CrewRules.city(cityRaw);
		String bio = CrewRules.bio(body.get("bio"));
		var dayRate = CrewRules.optionalRate(body.get("dayRate"));
		String nextRole = CrewRules.accountRoleAfterJoin(user.getRole());
		user.setFirstName(firstName);
		if (lastName != null) {
			user.setLastName(lastName);
		}
		users.save(user);
		if (!user.grantedRoles().contains(nextRole)) {
			// Crew role is granted by a super admin; the profile is saved meanwhile.
			roleService.request(user, nextRole, "Joined the crew directory");
		}

		CrewMember member = new CrewMember();
		member.setUserId(user.getId());
		member.setRoles(CrewRules.joinRoles(roles));
		member.setCity(city);
		member.setBio(bio);
		member.setDayRate(dayRate);
		member.setStatus("active");
		member = members.save(member);

		Map<String, Object> res = new HashMap<>(auth.tokens(user));
		res.put("crew", memberView(member));
		return res;
	}

	@Transactional
	public Map<String, Object> bid(User user, UUID needId, Map<String, Object> body) {
		return responseView(respond(user, needId, "bid", body));
	}

	@Transactional
	public Map<String, Object> interest(User user, UUID needId, Map<String, Object> body) {
		return responseView(respond(user, needId, "interest", body));
	}

	public Map<String, Object> desk(User user) {
		Organizer org = organiser(user);
		List<Map<String, Object>> eventRows = new ArrayList<>();
		for (Event event : events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId())) {
			Map<String, Object> row = new HashMap<>();
			row.put("id", event.getId());
			row.put("title", event.getTitle());
			row.put("city", event.getCity() == null ? "" : event.getCity());
			row.put("status", event.getStatus());
			row.put("startDateTime", event.getStartDateTime());
			eventRows.add(row);
		}
		Map<String, Object> desk = new HashMap<>();
		desk.put("events", eventRows);
		desk.put("roster", roster(null));
		desk.put("needs", needs.findByOrganizerIdOrderByCreatedAtDesc(org.getId()).stream().map(n -> {
			Map<String, Object> card = needCard(n);
			card.put("responses", responses.findByNeedIdOrderByCreatedAtAsc(n.getId()).stream().map(this::responseView).toList());
			return card;
		}).toList());
		desk.put("bookings", bookings.findByOrganizerIdOrderByCreatedAtDesc(org.getId()).stream().map(this::bookingView).toList());
		return desk;
	}

	@Transactional
	public Map<String, Object> postNeed(User user, UUID eventId, Map<String, Object> body) {
		Organizer org = organiser(user);
		Event event = ownedEvent(user, org, eventId);
		CrewNeed need = new CrewNeed();
		need.setOrganizerId(org.getId());
		need.setEventId(event.getId());
		need.setRole(CrewRules.role(str(body, "role")));
		need.setShift(CrewRules.shift(str(body, "shift")));
		need.setHeadcount(CrewRules.headcount(body.get("headcount")));
		Object rate = body.get("rate") != null ? body.get("rate") : body.get("budget");
		need.setRate(CrewRules.requiredRate(rate));
		Object note = body.get("note") != null ? body.get("note") : body.get("description");
		need.setNote(CrewRules.note(note));
		need.setStatus("open");
		return needCard(needs.save(need));
	}

	@Transactional
	public Map<String, Object> hire(User user, UUID eventId, Map<String, Object> body) {
		Organizer org = organiser(user);
		Event event = ownedEvent(user, org, eventId);
		CrewMember crew = members.findById(uuid(body.get("crewId"), "Crew member"))
				.orElseThrow(() -> ApiException.notFound("Crew member not found"));
		CrewRules.requireRoster("active".equals(crew.getStatus()));
		String role = CrewRules.role(str(body, "role"));
		String shift = CrewRules.shift(str(body, "shift"));
		CrewRules.holdsRole(CrewRules.splitRoles(crew.getRoles()), role);
		BigDecimal rate = CrewRules.requiredRate(body.get("rate"));
		CrewNeed need = openNeed(event.getId(), role, shift);
		CrewResponse existing = need == null ? null : responses.findByNeedIdAndCrewId(need.getId(), crew.getId()).orElse(null);
		if (existing != null && "picked".equals(existing.getStatus())) {
			throw ApiException.conflict("This person is already booked for that role and shift");
		}
		return bookingView(book(org, event, crew, role, shift, rate, "hire", need, existing));
	}

	@Transactional
	public Map<String, Object> pick(User user, UUID needId, UUID responseId) {
		Organizer org = organiser(user);
		CrewNeed need = needs.findById(needId).orElseThrow(() -> ApiException.notFound("Call not found"));
		if (!need.getOrganizerId().equals(org.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("You do not own this call");
		}
		if (!"open".equals(need.getStatus())) {
			throw ApiException.bad("This call is closed");
		}
		CrewResponse response = responses.findById(responseId).orElseThrow(() -> ApiException.notFound("Response not found"));
		if (!needId.equals(response.getNeedId())) {
			throw ApiException.bad("That response is for a different call");
		}
		if (!"open".equals(response.getStatus())) {
			throw ApiException.bad("Already decided");
		}
		CrewMember crew = members.findById(response.getCrewId()).orElseThrow(() -> ApiException.notFound("Crew member not found"));
		Event event = events.findById(need.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		BigDecimal rate = response.getAmount() != null ? response.getAmount() : need.getRate();
		CrewBooking booking = book(org, event, crew, need.getRole(), need.getShift(), rate, "pick", need, response);
		Map<String, Object> view = new HashMap<>();
		view.put("booking", bookingView(booking));
		view.put("need", needCard(need));
		return view;
	}

	/** Books an accepted hire request as a crew shift. Fills a matching open call if there is one. */
	@Transactional
	public UUID bookAcceptedRequest(UUID organizerId, UUID eventId, UUID crewId, String role, String shift, BigDecimal rate) {
		Organizer org = organizers.findById(organizerId).orElseThrow(() -> ApiException.notFound("Organiser not found"));
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		CrewMember crew = members.findById(crewId).orElseThrow(() -> ApiException.notFound("Crew member not found"));
		CrewNeed need = openNeed(eventId, role, shift);
		CrewResponse existing = need == null ? null : responses.findByNeedIdAndCrewId(need.getId(), crew.getId()).orElse(null);
		if (existing != null && !"open".equals(existing.getStatus())) existing = null;
		UUID id = book(org, event, crew, role, shift, rate, "request", need, existing).getId();
		bookings.flush(); // the hire request row references this booking via plain JDBC
		return id;
	}

	private CrewResponse respond(User user, UUID needId, String kind, Map<String, Object> body) {
		CrewMember crew = requireCrew(user);
		CrewNeed need = needs.findById(needId).orElseThrow(() -> ApiException.notFound("Call not found"));
		if (!"open".equals(need.getStatus())) {
			throw ApiException.bad("This call is closed");
		}
		CrewRules.holdsRole(CrewRules.splitRoles(crew.getRoles()), need.getRole());
		if (responses.findByNeedIdAndCrewId(needId, crew.getId()).isPresent()) {
			throw ApiException.conflict("You already responded to this call");
		}
		if (bookings.existsByEventIdAndCrewIdAndRoleAndShiftAndStatus(need.getEventId(), crew.getId(), need.getRole(), need.getShift(), "booked")) {
			throw ApiException.conflict("You are already booked for this call");
		}
		CrewResponse response = new CrewResponse();
		response.setNeedId(needId);
		response.setCrewId(crew.getId());
		response.setKind(kind);
		response.setAmount(CrewRules.responseAmount(kind, body == null ? null : body.get("amount")));
		response.setNote(CrewRules.note(body == null ? null : body.get("note")));
		response.setStatus("open");
		return responses.save(response);
	}

	private CrewBooking book(Organizer org, Event event, CrewMember crew, String role, String shift, BigDecimal rate,
			String source, CrewNeed need, CrewResponse response) {
		if (bookings.existsByEventIdAndCrewIdAndRoleAndShiftAndStatus(event.getId(), crew.getId(), role, shift, "booked")) {
			throw ApiException.conflict("This person is already booked for that role and shift");
		}
		CrewBooking booking = new CrewBooking();
		booking.setOrganizerId(org.getId());
		booking.setEventId(event.getId());
		booking.setCrewId(crew.getId());
		booking.setRole(role);
		booking.setShift(shift);
		booking.setRate(rate);
		booking.setSource(source);
		booking.setStatus("booked");
		if (need != null) {
			booking.setNeedId(need.getId());
		}
		if (response != null) {
			booking.setResponseId(response.getId());
			response.setStatus("picked");
			responses.save(response);
		}
		booking = bookings.save(booking);
		if (need != null) {
			int filled = filled(need);
			if ("filled".equals(CrewRules.statusFor(need.getHeadcount(), filled))) {
				need.setStatus("filled");
				needs.save(need);
				for (CrewResponse other : responses.findByNeedIdOrderByCreatedAtAsc(need.getId())) {
					if ("open".equals(other.getStatus())) {
						other.setStatus("passed");
						responses.save(other);
					}
				}
			}
		}
		users.findById(crew.getUserId()).ifPresent(person -> notify.whatsapp(person, "crew_booked",
				"Azantix booked you for " + CrewRules.label(role) + " · " + CrewRules.label(shift) + " at " + event.getTitle()
						+ ". Rate R" + rate.toPlainString() + "."));
		return booking;
	}

	private CrewMember requireCrew(User user) {
		CrewRules.rejectGate(AuthUser.current().isStaff());
		CrewMember crew = members.findByUserId(user.getId()).orElse(null);
		CrewRules.requireRoster(crew != null && "active".equals(crew.getStatus()));
		return crew;
	}

	private Organizer organiser(User user) {
		CrewRules.rejectGate(AuthUser.current().isStaff());
		Organizer org = organizers.findByUserId(user.getId()).orElse(null);
		if (org == null) {
			CrewRules.requireOrganiser(false);
			throw ApiException.forbidden("Organiser only");
		}
		if (!org.isApproved() && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Your organiser account is " + org.getStatus().replace('_', ' '));
		}
		return org;
	}

	private Event ownedEvent(User user, Organizer org, UUID eventId) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!AccessPolicy.isAdmin(user.getRole()) && !event.getOrganizerId().equals(org.getId())) {
			throw ApiException.forbidden("You do not own this event");
		}
		return event;
	}

	private CrewNeed openNeed(UUID eventId, String role, String shift) {
		return needs.findByEventIdAndRoleAndShiftAndStatus(eventId, role, shift, "open").stream().findFirst().orElse(null);
	}

	private int filled(CrewNeed need) {
		int count = 0;
		for (CrewBooking booking : bookings.findByNeedId(need.getId())) {
			if ("booked".equals(booking.getStatus())) {
				count++;
			}
		}
		return count;
	}

	private Map<String, Object> memberView(CrewMember member) {
		User user = users.findById(member.getUserId()).orElse(null);
		Map<String, Object> view = new HashMap<>();
		view.put("id", member.getId());
		view.put("name", user == null ? "Azantix crew" : user.displayName());
		view.put("city", member.getCity() == null ? "" : member.getCity());
		view.put("roles", CrewRules.splitRoles(member.getRoles()));
		view.put("bio", member.getBio() == null ? "" : member.getBio());
		if (member.getDayRate() != null) {
			view.put("dayRate", member.getDayRate());
		}
		view.put("status", member.getStatus());
		view.put("roster", "Azantix");
		return view;
	}

	private Map<String, Object> needCard(CrewNeed need) {
		Event event = events.findById(need.getEventId()).orElse(null);
		Map<String, Object> view = new HashMap<>();
		view.put("id", need.getId());
		view.put("eventId", need.getEventId());
		view.put("eventTitle", event == null ? "Event" : event.getTitle());
		view.put("city", event == null || event.getCity() == null ? "" : event.getCity());
		view.put("role", need.getRole());
		view.put("shift", need.getShift());
		view.put("headcount", need.getHeadcount());
		view.put("filled", filled(need));
		view.put("rate", need.getRate());
		view.put("note", need.getNote() == null ? "" : need.getNote());
		view.put("status", need.getStatus());
		view.put("responseCount", responses.findByNeedIdOrderByCreatedAtAsc(need.getId()).size());
		return view;
	}

	private Map<String, Object> responseView(CrewResponse response) {
		CrewMember crew = members.findById(response.getCrewId()).orElse(null);
		User user = crew == null ? null : users.findById(crew.getUserId()).orElse(null);
		CrewNeed need = needs.findById(response.getNeedId()).orElse(null);
		Map<String, Object> view = new HashMap<>();
		view.put("id", response.getId());
		view.put("crewId", response.getCrewId());
		view.put("name", user == null ? "Azantix crew" : user.displayName());
		view.put("city", crew == null || crew.getCity() == null ? "" : crew.getCity());
		view.put("roles", crew == null ? List.of() : CrewRules.splitRoles(crew.getRoles()));
		view.put("kind", response.getKind());
		if (response.getAmount() != null) {
			view.put("amount", response.getAmount());
		}
		view.put("note", response.getNote() == null ? "" : response.getNote());
		view.put("status", response.getStatus());
		if (need != null) {
			view.put("role", need.getRole());
			view.put("shift", need.getShift());
			view.put("eventTitle", eventTitle(need.getEventId()));
			view.put("needStatus", need.getStatus());
		}
		return view;
	}

	private Map<String, Object> bookingView(CrewBooking booking) {
		CrewMember crew = members.findById(booking.getCrewId()).orElse(null);
		User user = crew == null ? null : users.findById(crew.getUserId()).orElse(null);
		Map<String, Object> view = new HashMap<>();
		view.put("id", booking.getId());
		view.put("eventId", booking.getEventId());
		view.put("eventTitle", eventTitle(booking.getEventId()));
		view.put("crewId", booking.getCrewId());
		view.put("name", user == null ? "Azantix crew" : user.displayName());
		view.put("role", booking.getRole());
		view.put("shift", booking.getShift());
		view.put("rate", booking.getRate());
		view.put("source", booking.getSource());
		view.put("status", booking.getStatus());
		if (booking.getNeedId() != null) {
			view.put("needId", booking.getNeedId());
		}
		return view;
	}

	private String eventTitle(UUID eventId) {
		return events.findById(eventId).map(Event::getTitle).orElse("Event");
	}

	private static UUID uuid(Object raw, String label) {
		if (raw == null || raw.toString().isBlank()) {
			throw ApiException.bad(label + " is required");
		}
		try {
			return UUID.fromString(raw.toString());
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad(label + " is not valid");
		}
	}

	private static String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) {
			return null;
		}
		return body.get(key).toString();
	}
}
