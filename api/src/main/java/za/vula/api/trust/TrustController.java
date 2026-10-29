package za.vula.api.trust;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.WebOrigin;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

/** Reviews, checkout questions, Help centre requests and organiser API keys. Roles are checked here, on the server. */
@RestController
@RequestMapping("/api/v1")
public class TrustController {
	private final TrustService trust;
	private final AuthService auth;
	private final CatalogService catalog;
	private final String web;

	public TrustController(TrustService trust, AuthService auth, CatalogService catalog, @Value("${PUBLIC_WEB_URL:}") String web) {
		this.trust = trust;
		this.auth = auth;
		this.catalog = catalog;
		this.web = web == null || web.isBlank() ? WebOrigin.DEFAULT : web.replaceAll("/+$", "");
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	private User viewer() {
		return AuthUser.optional().map(a -> auth.require(a.id())).orElse(null);
	}

	// Reviews
	@GetMapping("/events/{id}/reviews")
	public Map<String, Object> reviews(@PathVariable UUID id) {
		return trust.reviews(id, viewer());
	}

	@PostMapping("/events/{id}/reviews")
	public Map<String, Object> review(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return trust.review(current(), id, body);
	}

	@GetMapping("/organiser-reviews/{slug}")
	public Map<String, Object> organiserReviews(@PathVariable String slug) {
		return trust.organiserReviews(slug);
	}

	@GetMapping("/admin/reviews")
	public List<Map<String, Object>> adminReviews(@RequestParam(defaultValue = "all") String status) {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return trust.adminReviews(status);
	}

	@PatchMapping("/admin/reviews/{id}")
	public Map<String, Object> moderate(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return trust.moderateReview(id, String.valueOf(body.get("status")));
	}

	// Checkout questions
	@GetMapping("/events/{id}/questions")
	public Map<String, Object> questions(@PathVariable UUID id) {
		return trust.questions(id);
	}

	@PutMapping("/organizer/events/{id}/questions")
	public Map<String, Object> saveQuestions(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return trust.saveQuestions(catalog.owned(current(), id), body);
	}

	@GetMapping("/orders/{id}/questions")
	public Map<String, Object> orderQuestions(@PathVariable UUID id) {
		return trust.orderQuestions(current(), id);
	}

	@PostMapping("/orders/{id}/answers")
	public Map<String, Object> answers(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return trust.answer(current(), id, body);
	}

	@GetMapping("/organizer/events/{id}/attendees.csv")
	public ResponseEntity<byte[]> attendees(@PathVariable UUID id) {
		Event e = catalog.owned(current(), id);
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"attendees-" + id + ".csv\"")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(trust.attendeesCsv(e).getBytes(StandardCharsets.UTF_8));
	}

	// Help centre
	@PostMapping("/help/requests")
	public Map<String, Object> support(@RequestBody Map<String, Object> body) {
		return trust.supportRequest(viewer(), body);
	}

	@GetMapping("/admin/support-requests")
	public List<Map<String, Object>> adminSupport(@RequestParam(defaultValue = "all") String status) {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return trust.adminSupport(status);
	}

	@PatchMapping("/admin/support-requests/{id}")
	public Map<String, Object> updateSupport(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return trust.updateSupport(id, body);
	}

	// Organiser API keys
	@GetMapping("/organizer/api-keys")
	public List<Map<String, Object>> keys() {
		return trust.keys(trust.organiser(current()));
	}

	@PostMapping("/organizer/api-keys")
	public Map<String, Object> createKey(@RequestBody(required = false) Map<String, Object> body) {
		return trust.createKey(trust.organiser(current()), body == null ? Map.of() : body);
	}

	@DeleteMapping("/organizer/api-keys/{id}")
	public Map<String, Object> revokeKey(@PathVariable UUID id) {
		return trust.revokeKey(trust.organiser(current()), id);
	}

	// Public read-only API (listed in HttpAccess.PUBLIC_GET); the key decides whose events are returned.
	@GetMapping("/public/events")
	public Map<String, Object> publicEvents(@RequestHeader(value = "X-Api-Key", required = false) String key) {
		return trust.publicEvents(key, web);
	}
}
