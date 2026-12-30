package za.vula.api.admin;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin-controlled Verified badges (V85). ADMIN or SUPER_ADMIN only; the service re-checks the database role. */
@RestController
@RequestMapping("/api/v1")
public class VerifiedBadgeController {
	private final VerifiedBadgeService badges;

	public VerifiedBadgeController(VerifiedBadgeService badges) {
		this.badges = badges;
	}

	@GetMapping("/admin/verified")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> list(@RequestParam(required = false) String q) {
		return badges.list(q);
	}

	@PatchMapping("/admin/shops/{id}/verify")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> verifyShop(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return badges.setShopVerified(id, VerifiedBadgeService.readVerified(body));
	}

	@PatchMapping("/admin/organizers/{id}/verify")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> verifyOrganizer(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return badges.setOrganizerVerified(id, VerifiedBadgeService.readVerified(body));
	}
}
