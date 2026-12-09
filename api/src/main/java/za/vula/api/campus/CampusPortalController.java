package za.vula.api.campus;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class CampusPortalController {
	private final CampusPortalService campus;
	private final AuthService auth;
	private final CampusHubService hub;

	public CampusPortalController(CampusPortalService campus, AuthService auth, CampusHubService hub) {
		this.campus = campus;
		this.hub = hub;
		this.auth = auth;
	}

	private User me() {
		return auth.require(AuthUser.current().id());
	}

	@GetMapping("/campus/societies")
	public Map<String, Object> societies() {
		return campus.home(me());
	}

	@PostMapping("/campus/societies")
	public Map<String, Object> start(@RequestBody Map<String, Object> body) {
		return campus.start(me(), body);
	}

	@PostMapping("/campus/societies/{id}/join")
	public Map<String, Object> join(@PathVariable UUID id) {
		return campus.join(me(), id, true);
	}

	@DeleteMapping("/campus/societies/{id}/join")
	public Map<String, Object> leave(@PathVariable UUID id) {
		return campus.join(me(), id, false);
	}

	@GetMapping("/campus/societies/{id}/manage")
	public Map<String, Object> manage(@PathVariable UUID id) {
		return campus.manage(me(), id);
	}

	@PutMapping("/campus/societies/{id}/profile")
	public Map<String, Object> profile(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return campus.updateProfile(me(), id, body);
	}

	@PostMapping("/campus/societies/{id}/admins")
	public Map<String, Object> addAdmin(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return campus.addAdminByEmail(me(), id, String.valueOf(body.getOrDefault("email", "")));
	}

	@DeleteMapping("/campus/societies/{id}/admins/{userId}")
	public Map<String, Object> removeAdmin(@PathVariable UUID id, @PathVariable UUID userId) {
		return campus.setAdmin(me(), id, userId, false);
	}

	@GetMapping("/campus/hub/{campus}")
	public org.springframework.http.ResponseEntity<Map<String, Object>> hub(@PathVariable String campus) {
		return org.springframework.http.ResponseEntity.ok()
				.cacheControl(org.springframework.http.CacheControl.noStore()).body(hub.hub(campus, me()));
	}

	@PutMapping("/campus/societies/{id}/events/{eventId}")
	public Map<String, Object> host(@PathVariable UUID id, @PathVariable UUID eventId) {
		return campus.host(me(), id, eventId, true);
	}

	@DeleteMapping("/campus/societies/{id}/events/{eventId}")
	public Map<String, Object> unhost(@PathVariable UUID id, @PathVariable UUID eventId) {
		return campus.host(me(), id, eventId, false);
	}

	@GetMapping("/ambassador/me")
	@PreAuthorize("hasRole('AMBASSADOR')")
	public Map<String, Object> ambassador() {
		return campus.ambassador(me());
	}

	@PostMapping("/ambassador/societies/{id}/endorse")
	@PreAuthorize("hasRole('AMBASSADOR')")
	public Map<String, Object> endorse(@PathVariable UUID id) {
		return campus.endorse(me(), id);
	}

	@GetMapping("/admin/societies")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> adminList(@RequestParam(required = false) String status) {
		return campus.adminList(status);
	}

	@PutMapping("/admin/societies/{id}/{action}")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> decide(@PathVariable UUID id, @PathVariable String action, @RequestBody(required = false) Map<String, Object> body) {
		return campus.decide(id, action, body);
	}

	@GetMapping("/super/ambassadors")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> ambassadors() {
		return campus.ambassadors();
	}

	@PutMapping("/super/ambassadors/{userId}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> assign(@PathVariable UUID userId, @RequestBody Map<String, Object> body) {
		return campus.assign(userId, body);
	}
}
