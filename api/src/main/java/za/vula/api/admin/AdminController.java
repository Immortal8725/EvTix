package za.vula.api.admin;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Admin console (/admin/**, role ADMIN or SUPER_ADMIN) and super admin console (/super/**, SUPER_ADMIN only).
 * The annotations are the first gate; AdminService re-checks each permission against the database role.
 */
@RestController
@RequestMapping("/api/v1")
public class AdminController {
	private final AdminService admin;

	public AdminController(AdminService admin) {
		this.admin = admin;
	}

	@GetMapping("/admin/overview")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> overview() {
		return admin.overview();
	}

	@GetMapping("/admin/applications")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> applications() {
		List<Map<String, Object>> rows = admin.pendingOrganisers();
		// "applications" is what the web page reads; "organisers" kept for older clients.
		return Map.of("applications", rows, "organisers", rows);
	}

	@PutMapping("/admin/applications/{id}/approve")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> approve(@PathVariable UUID id) {
		return admin.reviewOrganiser(id, true, null);
	}

	@PutMapping("/admin/applications/{id}/reject")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> reject(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.reviewOrganiser(id, false, str(body, "reason"));
	}

	@GetMapping("/admin/events")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> events(@RequestParam(required = false) String status) {
		return Map.of("events", admin.events(status));
	}

	@PutMapping("/admin/events/{id}/takedown")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> takedown(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.takedown(id, str(body, "reason"));
	}

	@PutMapping("/admin/events/{id}/restore")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> restore(@PathVariable UUID id) {
		return admin.restore(id);
	}

	@GetMapping("/admin/reports")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> reports(@RequestParam(required = false) String status) {
		return Map.of("reports", admin.reports(status));
	}

	@PutMapping("/admin/reports/{id}/resolve")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> resolve(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.resolveReport(id, str(body, "outcome"), str(body, "resolution"));
	}

	@GetMapping("/admin/lookup")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> lookup(@RequestParam(required = false) String q) {
		return admin.lookup(q);
	}

	@PostMapping("/admin/orders/{id}/refund")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> refund(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.refund(id, str(body, "reason"));
	}

	/** Feature an event in the home-page hero. Super admin only (annotation here, permission re-checked in the service). */
	@PutMapping("/super/events/{id}/featured")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> feature(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.setFeatured(id, body == null ? Map.of() : body);
	}

	@GetMapping("/super/admins")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> admins() {
		return Map.of("admins", admin.admins());
	}

	@PostMapping("/super/admins")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> addAdmin(@RequestBody Map<String, Object> body) {
		return admin.addAdmin(str(body, "phone"), str(body, "role"));
	}

	@PutMapping("/super/admins/{id}/promote")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> promote(@PathVariable UUID id) {
		return admin.promote(id);
	}

	@DeleteMapping("/super/admins/{id}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> removeAdmin(@PathVariable UUID id) {
		return admin.removeAdmin(id);
	}

	@GetMapping("/super/settings")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> settings() {
		return admin.settings();
	}

	@PutMapping("/super/settings")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> updateSettings(@RequestBody Map<String, Object> body) {
		return admin.updateSettings(body);
	}

	@GetMapping("/super/payouts")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> payouts(@RequestParam(required = false) String status) {
		return Map.of("payouts", admin.payouts(status));
	}

	@PutMapping("/super/payouts/{id}/approve")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> approvePayout(@PathVariable UUID id) {
		return admin.decidePayout(id, true, null);
	}

	@PutMapping("/super/payouts/{id}/hold")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> holdPayout(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return admin.decidePayout(id, false, str(body, "reason"));
	}

	@PutMapping("/super/payouts/{id}/release")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> releasePayout(@PathVariable UUID id) {
		return admin.releasePayout(id);
	}

	@GetMapping("/super/finance")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> finance() {
		return admin.finance();
	}

	@GetMapping("/super/organisers")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> organisers() {
		return Map.of("organisers", admin.organisers());
	}

	@PutMapping("/super/organisers/{id}/{action}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> standing(@PathVariable UUID id, @PathVariable String action,
			@RequestBody(required = false) Map<String, Object> body) {
		return admin.setOrganiserStanding(id, action, str(body, "reason"));
	}

	@GetMapping("/super/audit")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> audit(@RequestParam(defaultValue = "100") int limit) {
		List<Map<String, Object>> rows = admin.auditLog(limit);
		return Map.of("entries", rows);
	}

	private static String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) return null;
		return body.get(key).toString();
	}

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.RoleService roles;

	@GetMapping("/super/roles/requests")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> roleRequests() {
		return Map.of("requests", roles.pending());
	}

	@PutMapping("/super/roles/requests/{id}/{decision}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> decideRole(@PathVariable UUID id, @PathVariable String decision,
			@RequestBody(required = false) Map<String, Object> body) {
		return roles.decide(id, "approve".equals(decision), body == null || body.get("note") == null ? null : body.get("note").toString());
	}

	@GetMapping("/super/roles/user")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> roleLookup(@RequestParam String phone) {
		return roles.lookup(phone);
	}

	@PostMapping("/super/roles/user/{id}/grant")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> grantRole(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return roles.grant(id, String.valueOf(body.get("role")));
	}

	@PostMapping("/super/roles/user/{id}/revoke")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> revokeRole(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return roles.revoke(id, String.valueOf(body.get("role")));
	}
}
