package za.vula.api.service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.ActivityMatch;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.CampusMail;
import za.vula.api.campus.UniversityDirectory;
import za.vula.api.campus.WhatsAppPolicy;
import za.vula.api.common.ApiException;
import za.vula.api.domain.CampusCode;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.CampusCodeRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.OtpPolicy;

@Service
public class CampusService {
	private final UserRepo users;
	private final CampusCodeRepo codes;
	private final PasswordEncoder encoder;
	private final NotifyService notify;
	private final EventRepo events;
	private final TicketTypeRepo types;
	private final CatalogService catalog;

	public CampusService(UserRepo users, CampusCodeRepo codes, PasswordEncoder encoder, NotifyService notify,
			EventRepo events, TicketTypeRepo types, CatalogService catalog) {
		this.users = users;
		this.codes = codes;
		this.encoder = encoder;
		this.notify = notify;
		this.events = events;
		this.types = types;
		this.catalog = catalog;
	}

	@Transactional
	public Map<String, Object> requestCode(User user, String email) {
		String campus = UniversityDirectory.requireCampus(email);
		String normalized = email.trim().toLowerCase();
		OffsetDateTime now = OffsetDateTime.now();
		long gap = codes.countByUserIdAndCreatedAtAfter(user.getId(), now.minus(OtpPolicy.REQUEST_GAP));
		long window = codes.countByUserIdAndCreatedAtAfter(user.getId(), now.minus(OtpPolicy.REQUEST_WINDOW));
		OtpPolicy.assertCanRequest(gap, window);
		codes.findTopByUserIdOrderByCreatedAtDesc(user.getId())
				.ifPresent(latest -> OtpPolicy.assertNotLocked(latest.getAttempts(), latest.getCreatedAt(), now));
		String code = OtpPolicy.newCode();
		CampusCode row = new CampusCode();
		row.setUserId(user.getId());
		row.setEmail(normalized);
		row.setCodeHash(encoder.encode(code));
		row.setExpiresAt(now.plus(OtpPolicy.CODE_TTL));
		row.setUsed(false);
		codes.save(row);
		boolean sent = notify.deliverCampusCode(normalized, code);
		String message = sent
				? "A code was sent to your university email. It expires in 5 minutes."
				: CampusMail.notConfigured();
		CampusMail.assertNotLogged(message, code);
		Map<String, Object> out = new HashMap<>();
		out.put("verified", false);
		out.put("campus", campus);
		out.put("email", normalized);
		out.put("expiresIn", OtpPolicy.CODE_TTL.toSeconds());
		out.put("sent", sent);
		out.put("role", user.getRole());
		out.put("message", message);
		return out;
	}

	@Transactional
	public Map<String, Object> resend(User user) {
		CampusCode last = codes.findTopByUserIdOrderByCreatedAtDesc(user.getId())
				.orElseThrow(() -> ApiException.bad("Request a campus code first"));
		return requestCode(user, last.getEmail());
	}

	@Transactional
	public Map<String, Object> verify(User user, String rawCode) {
		CampusCode row = codes.findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(user.getId())
				.orElseThrow(() -> ApiException.unauthorized("Request a campus code first"));
		OffsetDateTime now = OffsetDateTime.now();
		OtpPolicy.assertUsable(row.getExpiresAt(), row.getAttempts(), now);
		if (!OtpPolicy.matches(encoder, rawCode, row.getCodeHash())) {
			row.setAttempts(row.getAttempts() + 1);
			codes.save(row);
			throw ApiException.unauthorized("Wrong code");
		}
		row.setUsed(true);
		codes.save(row);
		String campus = UniversityDirectory.requireCampus(row.getEmail());
		user.setCampusEmail(row.getEmail());
		user.setCampus(campus);
		user.setCampusVerified(true);
		user.setRole(CampusAccess.roleAfterVerify(user.getRole()));
		users.save(user);
		return Map.of("verified", true, "campus", campus, "email", row.getEmail(), "role", user.getRole());
	}

	public List<Map<String, Object>> nearby(User user) {
		if (!CampusAccess.allowsDiscovery("mine", user.isCampusVerified(), user.getCampus())) {
			throw ApiException.forbidden("Verify a university email first");
		}
		if (user.getCity() == null || user.getCity().isBlank()) {
			throw ApiException.bad("Set a city first");
		}
		List<Map<String, Object>> out = new ArrayList<>();
		List<Event> picked = new ArrayList<>();
		for (Event event : events.findByStatusOrderByStartDateTimeAsc("published")) {
			if (!ActivityMatch.sameCity(user.getCity(), event.getCity())) {
				continue;
			}
			if (!ActivityMatch.matches(event.getActivity(), user.getAffiliations())) {
				continue;
			}
			if (!CampusAccess.belongsTo(event.getCampus(), user.getCampus())) {
				continue;
			}
			picked.add(event);
		}
		// Views for the whole feed in one batch (was 5 to 7 queries per event).
		var views = catalog.eventViews(picked, false);
		for (int i = 0; i < picked.size(); i++) {
			Event event = picked.get(i);
			Map<String, Object> view = views.get(i);
			view.put("place", event.getVenueName() == null ? "" : event.getVenueName());
			view.put("admission", admission(event));
			out.add(view);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> digest(User user) {
		if (!WhatsAppPolicy.digest(user.isWhatsappOptIn())) {
			throw ApiException.bad("WhatsApp is off. Turn it on if you want a digest.");
		}
		if (WhatsAppPolicy.nearbyBlast()) {
			throw ApiException.bad("Nearby events are not sent one by one");
		}
		List<Map<String, Object>> found = nearby(user);
		if (found.isEmpty()) {
			return Map.of("sent", false, "count", 0, "message", "No affiliated activities in your city right now.");
		}
		StringBuilder titles = new StringBuilder();
		for (Map<String, Object> event : found) {
			if (!titles.isEmpty()) {
				titles.append("; ");
			}
			titles.append(event.get("title")).append(" at ").append(event.get("place"));
		}
		String body = "Azantix digest for " + user.getCity().trim() + ": " + titles
				+ ". Open Azantix to claim a free activity or pay for a ticket.";
		notify.whatsapp(user, "campus_digest", body);
		return Map.of("sent", true, "count", found.size());
	}

	private String admission(Event event) {
		BigDecimal min = null;
		BigDecimal max = null;
		for (TicketType type : types.findByEventIdAndActiveTrueOrderBySortOrderAsc(event.getId())) {
			BigDecimal price = type.getPrice() == null ? BigDecimal.ZERO : type.getPrice();
			min = min == null || price.compareTo(min) < 0 ? price : min;
			max = max == null || price.compareTo(max) > 0 ? price : max;
		}
		if (max == null || max.signum() == 0) {
			return "free";
		}
		if (min != null && min.signum() == 0) {
			return "free-and-paid";
		}
		return "paid";
	}
}
