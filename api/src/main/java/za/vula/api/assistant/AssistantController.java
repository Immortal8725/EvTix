package za.vula.api.assistant;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.Organizer;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

@RestController
@RequestMapping("/api/v1/organizer/assistant")
@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
public class AssistantController {
	private final AssistantService assistant;
	private final CatalogService catalog;
	private final AuthService auth;

	public AssistantController(AssistantService assistant, CatalogService catalog, AuthService auth) {
		this.assistant = assistant;
		this.catalog = catalog;
		this.auth = auth;
	}

	private Organizer me() {
		return catalog.requireOrganizer(auth.require(AuthUser.current().id()));
	}

	@PostMapping("/copy")
	public Map<String, Object> copy(@RequestBody Map<String, String> b) {
		return assistant.copy(me(), new AssistantRules.Draft(b.get("title"), b.get("category"), b.get("city"), b.get("venue"), b.get("when"), b.get("lineup"), b.get("vibe")));
	}

	@GetMapping("/price")
	public Map<String, Object> price(@RequestParam(defaultValue = "") String category, @RequestParam(defaultValue = "") String city,
			@RequestParam(defaultValue = "false") boolean student) {
		return assistant.price(me(), category, city, student);
	}

	@GetMapping("/events/{id}/insights")
	public Map<String, Object> insights(@PathVariable UUID id) {
		return assistant.insights(me(), id);
	}
}
