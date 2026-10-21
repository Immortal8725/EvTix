package za.vula.api.organiser;

import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

@RestController
@RequestMapping("/api/v1/organizer/launch-kit")
@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
public class LaunchKitController {
	private final CatalogService catalog;
	private final AuthService auth;

	public LaunchKitController(CatalogService catalog, AuthService auth) {
		this.catalog = catalog;
		this.auth = auth;
	}

	@GetMapping
	public Map<String, Object> kits() {
		List<Map<String, Object>> out = new ArrayList<>();
		for (LaunchKit.Kit k : LaunchKit.KITS) {
			out.add(Map.of("id", k.id(), "name", k.name(), "community", k.community(), "studentOnly", k.studentGated(),
					"checklist", k.checklist(), "ticketTypes", LaunchKit.types(k.id(), 200)));
		}
		return Map.of("kits", out);
	}

	/** Creates a draft event from a kit. The organiser reviews it before publishing. */
	@PostMapping("/{kit}")
	public Map<String, Object> create(@PathVariable String kit, @RequestBody Map<String, Object> answers) {
		LaunchKit.Kit k = LaunchKit.find(kit).orElseThrow(() -> ApiException.notFound("No such launch kit"));
		Map<String, Object> body;
		try {
			body = LaunchKit.eventBody(k, answers);
		} catch (java.time.format.DateTimeParseException | NumberFormatException e) {
			throw ApiException.bad("Check the date, time and capacity");
		}
		var e = catalog.createEvent(auth.require(AuthUser.current().id()), body);
		return Map.of("eventId", e.getId(), "status", e.getStatus(), "checklist", k.checklist());
	}
}
