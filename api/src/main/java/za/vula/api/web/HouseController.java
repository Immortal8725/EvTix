package za.vula.api.web;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.campus.CampusAccess;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.HouseService;

@RestController
@RequestMapping("/api/v1")
public class HouseController {
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.onsale.BotGuard botGuard;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.repo.EventRepo eventRepo;

	private final HouseService house;
	private final AuthService auth;

	public HouseController(HouseService house, AuthService auth) {
		this.house = house;
		this.auth = auth;
	}

	@GetMapping("/events/{id}/embed")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> embedSettings(@PathVariable UUID id,
			@RequestParam(required = false) String webOrigin) {
		return house.embedSettings(auth.require(AuthUser.current().id()), id, webOrigin);
	}

	@PutMapping("/events/{id}/embed")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> saveEmbed(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return house.saveEmbed(auth.require(AuthUser.current().id()), id, body, str(body, "webOrigin"));
	}

	@GetMapping("/embed/{slug}/policy")
	public Map<String, Object> embedPolicy(@PathVariable String slug) {
		return house.embedPolicy(slug);
	}

	@GetMapping("/embed/{slug}")
	public Map<String, Object> embedShop(@PathVariable String slug, @RequestParam(required = false) String parent,
			@RequestHeader(value = "Origin", required = false) String origin,
			@RequestHeader(value = "Referer", required = false) String referer) {
		return house.embedShop(slug, origin, referer, parent);
	}

	@PutMapping("/events/{id}/queue")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> saveQueue(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return house.saveQueue(auth.require(AuthUser.current().id()), id, body);
	}

	@PostMapping("/events/{id}/queue/join")
	public Map<String, Object> joinQueue(@PathVariable UUID id, jakarta.servlet.http.HttpServletRequest req) {
		var user = auth.require(AuthUser.current().id());
		botGuard.check(eventRepo.findById(id).orElse(null), user.getId(), req, true);
		return house.joinQueue(user, id);
	}

	@GetMapping("/events/{id}/queue")
	public Map<String, Object> queueStatus(@PathVariable UUID id) {
		User viewer = seatViewer(id);
		return house.queueStatus(id, viewer == null ? null : viewer.getId());
	}

	@PutMapping("/events/{id}/seal")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> saveSeal(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return house.saveSeal(auth.require(AuthUser.current().id()), id, body);
	}

	@PutMapping("/events/{id}/seat-map")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> saveSeatMap(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return house.saveSeatMap(auth.require(AuthUser.current().id()), id, body);
	}

	@GetMapping("/events/{id}/seats")
	public Map<String, Object> seats(@PathVariable UUID id) {
		seatViewer(id);
		return house.seatMap(id);
	}

	@GetMapping("/events/{id}/seats/best")
	public Map<String, Object> bestSeats(@PathVariable UUID id, @RequestParam(defaultValue = "2") int count,
			@RequestParam(required = false) String section, @RequestParam(defaultValue = "false") boolean wheelchair) {
		seatViewer(id);
		return house.bestSeats(id, count, section, wheelchair);
	}

	private User seatViewer(UUID id) {
		var event = eventRepo.findById(id).orElseThrow(() -> ApiException.notFound("Event not found"));
		User viewer = AuthUser.optional().map(a -> auth.require(a.id())).orElse(null);
		if (!CampusAccess.visible(event.isStudentGated(), event.getCampus(), viewer != null && viewer.isCampusVerified(),
				viewer == null ? null : viewer.getCampus())) {
			throw ApiException.notFound("Event not found");
		}
		return viewer;
	}

	@PutMapping("/events/{id}/seats/attributes")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> seatAttributes(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return house.seatAttributes(auth.require(AuthUser.current().id()), id, body);
	}

	@PostMapping("/events/{id}/seats/hold")
	@SuppressWarnings("unchecked")
	public Map<String, Object> holdSeats(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		List<UUID> seatIds = new ArrayList<>();
		Object raw = body.get("seatIds");
		if (raw instanceof List<?> list) {
			for (Object item : list) {
				seatIds.add(UUID.fromString(item.toString()));
			}
		}
		return house.holdSeats(auth.require(AuthUser.current().id()), id, seatIds);
	}

	@PostMapping("/door/sales")
	@PreAuthorize("hasAnyRole('SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> doorSale(@RequestBody Map<String, Object> body) {
		return house.doorSale(AuthUser.current(), body);
	}

	@PostMapping("/door/badges")
	@PreAuthorize("hasAnyRole('SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> doorBadge(@RequestBody Map<String, Object> body) {
		return house.doorBadge(AuthUser.current(), body);
	}

	@GetMapping("/door/audit")
	@PreAuthorize("hasAnyRole('SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> doorAudit(@RequestParam(required = false) UUID eventId) {
		// Optional so the role check above answers first; a missing id is then a 400.
		if (eventId == null) {
			throw ApiException.bad("Choose an event");
		}
		return house.doorAudit(AuthUser.current(), eventId);
	}

	private static String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) {
			return null;
		}
		return body.get(key).toString();
	}
}
