package za.vula.api.attendance;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

/** Campus attendance registers. Roles are enforced here and again in the service (gate session, event ownership). */
@RestController
@RequestMapping("/api/v1")
public class AttendanceController {
	private final AttendanceService service;
	private final AuthService auth;
	private final CatalogService catalog;
	private final String webBase;
	private final SeriesService series;
	@org.springframework.beans.factory.annotation.Autowired
	private IdEntryService idEntry;
	private final za.vula.api.repo.EventRepo events;

	public AttendanceController(AttendanceService service, AuthService auth, CatalogService catalog, SeriesService series,
			za.vula.api.repo.EventRepo events, @Value("${VULA_WEB_BASE:https://azantix.co.za}") String webBase) {
		this.series = series;
		this.events = events;
		this.service = service;
		this.auth = auth;
		this.catalog = catalog;
		this.webBase = webBase;
	}

	private User me() {
		AuthUser a = AuthUser.current();
		if (a.isStaff()) throw za.vula.api.common.ApiException.forbidden("Sign in with your own account");
		return auth.require(a.id());
	}

	// Student
	@GetMapping("/me/student-profile")
	public Map<String, Object> profile() { return service.profile(me()); }

	@PutMapping("/me/student-profile")
	public Map<String, Object> save(@RequestBody Map<String, Object> body) { return service.saveProfile(me(), body); }

	@DeleteMapping("/me/student-profile")
	public Map<String, Object> delete() { return service.deleteProfile(me()); }

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.repo.AttendanceRepo attendance;

	/** Buyer app "My tickets": which sessions (or the one-off event) I was marked present for. Own rows only. */
	@GetMapping("/me/attendance")
	public Map<String, Object> myAttendance(@RequestParam UUID eventId) {
		User u = me();
		var rows = attendance.findByEventIdAndUserIdOrderByCheckedInAtAsc(eventId, u.getId()).stream().map(a -> {
			Map<String, Object> m = new java.util.LinkedHashMap<>();
			m.put("sessionId", a.getSessionId());
			m.put("checkedInAt", a.getCheckedInAt() == null ? null : a.getCheckedInAt().toString());
			m.put("method", a.getMethod());
			m.put("flagged", a.isFlagged());
			return m;
		}).toList();
		return Map.of("eventId", eventId, "marks", rows);
	}

	@PostMapping("/events/{id}/checkin")
	public Map<String, Object> selfCheckIn(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return service.selfCheckIn(me(), id, body);
	}

	/** Public: upcoming sessions of a series (GET /events/** is open). */
	@GetMapping("/events/{id}/sessions")
	public List<Map<String, Object>> publicSessions(@PathVariable UUID id) {
		var viewer = AuthUser.optional().filter(a -> !a.isStaff()).map(a -> auth.require(a.id())).orElse(null);
		var e = catalog.publicEvent(id.toString(), viewer);
		if (!"published".equals(e.getStatus()) || !SeriesService.isSeries(e)) return List.of();
		return series.repo().findByEventIdAndStartsAtAfterOrderByStartsAtAsc(id, OffsetDateTime.now().minusHours(12)).stream()
				.map(SeriesService::sessionView).toList();
	}

	// Organiser: recurring series (owner or admin)
	@GetMapping("/organizer/events/{id}/series")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> seriesView(@PathVariable UUID id) {
		var e = catalog.owned(me(), id);
		series.ensure(e);
		return series.view(e);
	}

	@PutMapping("/organizer/events/{id}/series")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> seriesSet(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return series.setRule(catalog.owned(me(), id), body);
	}

	@PatchMapping("/organizer/events/{id}/sessions/{sessionId}")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> sessionEdit(@PathVariable UUID id, @PathVariable UUID sessionId, @RequestBody Map<String, Object> body) {
		return series.editSession(catalog.owned(me(), id), sessionId, body);
	}

	@PostMapping("/organizer/events/{id}/series/cancel")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> seriesCancel(@PathVariable UUID id) {
		return series.cancelSeries(catalog.owned(me(), id));
	}

	// Organiser (owner or admin)
	@GetMapping("/organizer/events/{id}/attendance")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> list(@PathVariable UUID id, @RequestParam(required = false) UUID sessionId) {
		return service.list(catalog.owned(me(), id), sessionId);
	}

	@GetMapping(value = "/organizer/events/{id}/attendance.csv")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public ResponseEntity<byte[]> csv(@PathVariable UUID id, @RequestParam(required = false) UUID sessionId,
			@RequestParam(defaultValue = "false") boolean summary) {
		var event = catalog.owned(me(), id);
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"register-" + id + ".csv\"")
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(service.csv(event, sessionId, summary).getBytes(StandardCharsets.UTF_8));
	}

	@GetMapping("/organizer/events/{id}/venue-code")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> venueCode(@PathVariable UUID id) {
		return service.venueDisplay(catalog.owned(me(), id), webBase);
	}

	// Gate crew (staff session bound to one event)
	/** Gate picker: the session running now, or today's next one, for the crew's assigned event. */
	@GetMapping("/gate/attendance/session")
	public Map<String, Object> gateSession() {
		AuthUser staff = AuthUser.current();
		za.vula.api.security.AccessPolicy.requireGateSession(staff);
		var e = events.findById(staff.eventId()).orElseThrow(() -> za.vula.api.common.ApiException.notFound("Event not found"));
		Map<String, Object> out = new java.util.HashMap<>();
		out.put("eventId", e.getId());
		out.put("title", e.getTitle());
		out.put("series", SeriesService.isSeries(e));
		out.put("register", e.isAttendanceRegister());
		out.put("studentsOnly", e.isStudentGated());
		var now = series.current(e, OffsetDateTime.now());
		var today = now != null ? now : series.todayFor(List.of(e.getId())).get(e.getId());
		out.put("session", today == null ? null : SeriesService.sessionView(today));
		out.put("running", now != null);
		return out;
	}

	@PostMapping("/gate/attendance/card")
	public Map<String, Object> card(@RequestBody Map<String, Object> body) {
		return service.cardScan(AuthUser.current(), str(body.get("card")), str(body.get("kind")), null, str(body.get("clientId")));
	}

	@PostMapping("/gate/attendance/card/link")
	public Map<String, Object> link(@RequestBody Map<String, Object> body) {
		return service.linkCard(AuthUser.current(), str(body.get("card")), str(body.get("kind")), str(body.get("studentNumber")));
	}

	// Lost-phone entry: holder saves ID + backup code; crew admit with both.
	@GetMapping("/me/id-entry")
	public Map<String, Object> idEntryStatus() { return idEntry.status(me()); }

	@PutMapping("/me/id-entry")
	public Map<String, Object> idEntrySave(@RequestBody Map<String, Object> body) { return idEntry.saveId(me(), body); }

	@DeleteMapping("/me/id-entry")
	public Map<String, Object> idEntryRemove() { return idEntry.removeId(me()); }

	@PostMapping("/me/id-entry/backup-code")
	public Map<String, Object> idEntryCode() { return idEntry.regenerate(me()); }

	@PostMapping("/gate/attendance/id-entry")
	public Map<String, Object> idEntryAdmit(@RequestBody Map<String, Object> body) {
		return idEntry.admit(AuthUser.current(), str(body.get("kind")), str(body.get("number")), str(body.get("code")));
	}

	@PostMapping("/gate/attendance/manual")
	public Map<String, Object> manual(@RequestBody Map<String, Object> body) {
		UUID tid = body.get("ticketId") == null ? null : UUID.fromString(body.get("ticketId").toString());
		return service.manual(AuthUser.current(), str(body.get("studentNumber")), tid, (OffsetDateTime) null, str(body.get("clientId")));
	}

	@PostMapping("/gate/attendance/sync")
	@SuppressWarnings("unchecked")
	public Map<String, Object> sync(@RequestBody Map<String, Object> body) {
		return service.sync(AuthUser.current(), (List<Map<String, Object>>) body.get("items"));
	}

	private static String str(Object o) { return o == null ? null : o.toString(); }
}
