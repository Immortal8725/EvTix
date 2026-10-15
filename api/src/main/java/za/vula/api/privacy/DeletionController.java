package za.vula.api.privacy;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class DeletionController {
	private final DeletionService deletion;

	public DeletionController(DeletionService deletion) {
		this.deletion = deletion;
	}

	@GetMapping("/users/me/deletion-request")
	public Map<String, Object> mine() {
		return deletion.mine(AuthUser.current().id());
	}

	@PostMapping("/users/me/deletion-request")
	public Map<String, Object> request(@RequestBody(required = false) Map<String, Object> body) {
		Object r = body == null ? null : body.get("reason");
		return deletion.request(AuthUser.current().id(), r == null ? null : r.toString());
	}

	@DeleteMapping("/users/me/deletion-request")
	public Map<String, Object> withdraw() {
		return deletion.withdraw(AuthUser.current().id());
	}

	@GetMapping("/super/deletion-requests")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> queue() {
		return deletion.queue();
	}

	@PutMapping("/super/deletion-requests/{id}/{action}")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> decide(@PathVariable UUID id, @PathVariable String action,
			@RequestBody(required = false) Map<String, Object> body) {
		Object n = body == null ? null : body.get("note");
		return deletion.decide(id, action, n == null ? null : n.toString());
	}
}
