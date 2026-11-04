package za.vula.api.insights;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

/** Real-time analytics, check-in and sales reports for organisers, and the Gate phone heartbeat. */
@RestController
@RequestMapping("/api/v1")
public class InsightsController {
	private final InsightsService svc;
	private final AuthService auth;

	public InsightsController(InsightsService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	@PostMapping("/scan/heartbeat")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> heartbeat(@RequestBody Map<String, Object> body) {
		return svc.heartbeat(AuthUser.current(), body);
	}

	@GetMapping("/organizer/events/{id}/door")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> door(@PathVariable UUID id, @RequestParam(defaultValue = "120") int minutes) {
		return svc.door(auth.require(AuthUser.current().id()), id, minutes);
	}

	@GetMapping("/organizer/events/{id}/buyer-origins")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> buyerOrigins(@PathVariable UUID id) {
		return svc.buyerOrigins(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/organizer/events/{id}/no-shows")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> noShows(@PathVariable UUID id) {
		return svc.noShows(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/organizer/events/{id}/crew-performance")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public List<Map<String, Object>> crew(@PathVariable UUID id) {
		return svc.crew(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/organizer/events/{id}/export")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public ResponseEntity<byte[]> export(@PathVariable UUID id, @RequestParam String kind,
			@RequestParam(defaultValue = "false") boolean fullContacts, HttpServletRequest req) {
		String csv = svc.export(auth.require(AuthUser.current().id()), id, kind, fullContacts, req.getRemoteAddr());
		String name = "azantix-" + kind.replaceAll("[^a-z]", "") + "-" + id.toString().substring(0, 8) + ".csv";
		return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8)).body(csv.getBytes(StandardCharsets.UTF_8));
	}

	@GetMapping("/organizer/events/{id}/exports")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public List<Map<String, Object>> exportLog(@PathVariable UUID id) {
		return svc.exportLog(auth.require(AuthUser.current().id()), id);
	}

	@GetMapping("/organizer/data-retention")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> retention() {
		return svc.retention(auth.require(AuthUser.current().id()));
	}

	@PutMapping("/organizer/data-retention")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER')")
	public Map<String, Object> setRetention(@RequestBody Map<String, Object> body) {
		return svc.setRetention(auth.require(AuthUser.current().id()), body.get("days"));
	}
}
