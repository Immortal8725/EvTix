package za.vula.api.transport;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class TransportController {
	private static final String ORGANISER = "hasAnyRole('ORGANIZER','ORGANISER','ADMIN')";
	private static final String GATE = "hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')";
	private final TransportService svc;
	private final AuthService auth;

	public TransportController(TransportService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	private User me() {
		return auth.require(AuthUser.current().id());
	}

	// Public: ride links and shuttle routes for an event.
	@GetMapping("/events/{eventId}/transport")
	public Map<String, Object> transport(@PathVariable UUID eventId) {
		return svc.eventTransport(eventId);
	}

	// Organiser
	@GetMapping("/organizer/events/{eventId}/shuttles")
	@PreAuthorize(ORGANISER)
	public List<Map<String, Object>> routes(@PathVariable UUID eventId) {
		return svc.organiserRoutes(me(), eventId);
	}

	@PostMapping("/organizer/events/{eventId}/shuttles")
	@PreAuthorize(ORGANISER)
	public Map<String, Object> create(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return svc.saveRoute(me(), eventId, null, body);
	}

	@PutMapping("/organizer/events/{eventId}/shuttles/{routeId}")
	@PreAuthorize(ORGANISER)
	public Map<String, Object> update(@PathVariable UUID eventId, @PathVariable UUID routeId, @RequestBody Map<String, Object> body) {
		return svc.saveRoute(me(), eventId, routeId, body);
	}

	@PutMapping("/organizer/events/{eventId}/ride-home-reminder")
	@PreAuthorize(ORGANISER)
	public Map<String, Object> reminder(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return svc.setRideHomeReminder(me(), eventId, Boolean.TRUE.equals(body.get("on")));
	}

	@PostMapping("/organizer/events/{eventId}/shuttle-job")
	@PreAuthorize(ORGANISER)
	public Object job(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return svc.postShuttleJob(me(), eventId, body);
	}

	@GetMapping("/organizer/events/{eventId}/lift-reports")
	@PreAuthorize(ORGANISER)
	public List<Map<String, Object>> liftReports(@PathVariable UUID eventId) {
		return svc.organiserReports(me(), eventId);
	}

	// Buyer
	@GetMapping("/orders/{orderId}/shuttle")
	public Map<String, Object> orderShuttle(@PathVariable UUID orderId) {
		return svc.orderShuttle(me(), orderId);
	}

	@PutMapping("/orders/{orderId}/shuttle")
	public Map<String, Object> setShuttle(@PathVariable UUID orderId, @RequestBody Map<String, Object> body) {
		return svc.setShuttle(me(), orderId, body);
	}

	@GetMapping("/tickets/{ticketId}/shuttle")
	public Map<String, Object> ticketShuttle(@PathVariable UUID ticketId) {
		return svc.ticketShuttle(me(), ticketId);
	}

	// Gate
	@GetMapping("/scan/shuttle/{eventId}")
	@PreAuthorize(GATE)
	public Map<String, Object> manifest(@PathVariable UUID eventId) {
		return svc.manifest(AuthUser.current(), eventId);
	}

	@PostMapping("/scan/shuttle/{eventId}/board/{bookingId}")
	@PreAuthorize(GATE)
	public Map<String, Object> board(@PathVariable UUID eventId, @PathVariable UUID bookingId) {
		return svc.board(AuthUser.current(), eventId, bookingId);
	}

	// Lift sharing (ticket holders)
	@GetMapping("/events/{eventId}/lifts")
	public Map<String, Object> lifts(@PathVariable UUID eventId) {
		return svc.matches(me(), eventId);
	}

	@PutMapping("/events/{eventId}/lifts/me")
	public Map<String, Object> optIn(@PathVariable UUID eventId, @RequestBody Map<String, Object> body) {
		return svc.optIn(me(), eventId, body);
	}

	@DeleteMapping("/events/{eventId}/lifts/me")
	public Map<String, Object> optOut(@PathVariable UUID eventId) {
		return svc.optOut(me(), eventId);
	}

	@PostMapping("/lifts/{offerId}/request")
	public Map<String, Object> request(@PathVariable UUID offerId) {
		return svc.request(me(), offerId);
	}

	@PostMapping("/lift-requests/{requestId}")
	public Map<String, Object> answer(@PathVariable UUID requestId, @RequestBody Map<String, Object> body) {
		return svc.answer(me(), requestId, Boolean.TRUE.equals(body.get("accept")));
	}

	@PostMapping("/lifts/{offerId}/report")
	public Map<String, Object> report(@PathVariable UUID offerId, @RequestBody Map<String, Object> body) {
		return svc.report(me(), offerId, body);
	}
}
