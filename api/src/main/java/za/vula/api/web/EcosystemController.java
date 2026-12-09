package za.vula.api.web;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.MediaType;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CampusService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.EcosystemService;
import za.vula.api.service.ScanService;

@RestController
@RequestMapping("/api/v1")
public class EcosystemController {
	private final EcosystemService eco;
	private final AuthService auth;
	private final CatalogService catalog;
	private final ScanService scan;
	private final CampusService campus;
	private final za.vula.api.vendor.VendorService vendorPortal;

	public EcosystemController(EcosystemService eco, AuthService auth, CatalogService catalog, ScanService scan,
			CampusService campus, za.vula.api.vendor.VendorService vendorPortal) {
		this.vendorPortal = vendorPortal;
		this.eco = eco;
		this.auth = auth;
		this.catalog = catalog;
		this.scan = scan;
		this.campus = campus;
	}

	@GetMapping("/meta")
	public Map<String, Object> meta() {
		return eco.meta();
	}

	@GetMapping("/venues/{slug}")
	public Map<String, Object> venue(@PathVariable String slug) {
		return eco.venuePortal(slug);
	}

	@GetMapping("/events/{id}/drinks")
	public Map<String, Object> drinks(@PathVariable UUID id) {
		return Map.of("drinks", eco.drinksFor(id));
	}

	@GetMapping("/events/{id}/memories")
	public ResponseEntity<Map<String, Object>> memories(@PathVariable UUID id) {
		User viewer = AuthUser.optional().filter(u -> u.staffId() == null).map(u -> auth.require(u.id())).orElse(null);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization")
				.body(Map.of("posts", eco.memories(id, viewer)));
	}

	@PostMapping("/events/{id}/memories")
	public Object postMemory(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		boolean consent = body.get("consent") != null && Boolean.parseBoolean(body.get("consent").toString());
		return eco.postMemory(me(), id, str(body, "caption"), str(body, "image"), consent, str(body, "imageUrl"));
	}

	@GetMapping(value = "/memories/{id}/photo", produces = MediaType.IMAGE_JPEG_VALUE)
	public ResponseEntity<byte[]> memoryPhoto(@PathVariable UUID id) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_JPEG)
				.header("X-Content-Type-Options", "nosniff").body(eco.memoryPhoto(id));
	}

	@DeleteMapping("/events/{id}/memories/{postId}")
	public Map<String, Object> deleteMemory(@PathVariable UUID id, @PathVariable UUID postId) {
		return eco.deleteMemory(me(), id, postId);
	}

	@GetMapping("/organizer/events/{id}/memories")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> memoryQueue(@PathVariable UUID id) {
		return Map.of("posts", eco.moderateQueue(me(), id));
	}

	@PostMapping("/organizer/events/{id}/memories/{postId}")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> moderateMemory(@PathVariable UUID id, @PathVariable UUID postId, @RequestBody Map<String, Object> body) {
		return eco.moderateMemory(me(), id, postId, str(body, "status"));
	}

	@PostMapping("/users/campus")
	public Map<String, Object> campus(@RequestBody Map<String, Object> body) {
		return campus.requestCode(me(), str(body, "email"));
	}

	@PostMapping("/users/campus/verify")
	public Map<String, Object> campusVerify(@RequestBody Map<String, Object> body) {
		return campus.verify(me(), str(body, "code"));
	}

	@PostMapping("/users/campus/resend")
	public Map<String, Object> campusResend() {
		return campus.resend(me());
	}

	@GetMapping("/campus/nearby")
	public Map<String, Object> nearby() {
		var list = campus.nearby(me());
		return Map.of("events", list, "total", list.size());
	}

	@PostMapping("/campus/digest")
	public Map<String, Object> digest() {
		return campus.digest(me());
	}

	@GetMapping("/jobs")
	public Map<String, Object> jobs(@RequestParam(required = false) String trade) {
		return Map.of("jobs", eco.openJobs(trade));
	}

	@GetMapping("/jobs/{id}")
	public Map<String, Object> job(@PathVariable UUID id) {
		return vendorPortal.jobDetail(id);
	}

	@PostMapping("/vendors/apply")
	public Object vendor(@RequestBody Map<String, Object> body) {
		return eco.applyVendor(me(), body);
	}

	@PostMapping("/organizer/jobs")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Object postJob(@RequestBody Map<String, Object> body) {
		return eco.postJob(me(), body);
	}

	@PostMapping("/jobs/{id}/bids")
	@PreAuthorize("hasRole('VENDOR')")
	public Object bid(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return vendorPortal.placeBid(id, body);
	}

	@PostMapping("/jobs/{id}/award/{bidId}")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> award(@PathVariable UUID id, @PathVariable UUID bidId) {
		return eco.award(me(), id, bidId);
	}

	@PostMapping("/milestones/{id}/release")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> release(@PathVariable UUID id) {
		return eco.releaseMilestone(me(), id);
	}

	@GetMapping("/stokvels")
	public Map<String, Object> stokvels() {
		return Map.of("stokvels", eco.publicStokvels());
	}

	@PostMapping("/stokvels")
	public Map<String, Object> createStokvel(@RequestBody Map<String, Object> body) {
		return eco.stokvelView(eco.createStokvel(me(), body), me());
	}

	@GetMapping("/stokvels/{id}")
	public Map<String, Object> getStokvel(@PathVariable UUID id) {
		var s = eco.stokvels().findById(id).orElseThrow(() -> za.vula.api.common.ApiException.notFound("Stokvel not found"));
		return eco.stokvelView(s, me());
	}

	@PostMapping("/stokvels/{id}/join")
	public Map<String, Object> joinStokvel(@PathVariable UUID id) {
		return eco.joinStokvel(me(), id);
	}

	@PostMapping("/stokvels/{id}/contribute")
	public Map<String, Object> contribute(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return eco.contribute(me(), id, new BigDecimal(body.get("amount").toString()),
				body.getOrDefault("method", "eft").toString());
	}

	@GetMapping("/organizer/events/{id}/pricing")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> pricing(@PathVariable UUID id) {
		catalog.owned(me(), id);
		return eco.pricing(id);
	}

	@PostMapping("/organizer/events/{id}/pricing/apply")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> applyPrice(@PathVariable UUID id) {
		return eco.applyPricing(me(), id);
	}

	@PostMapping("/organizer/advance")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Object advance() {
		return eco.requestAdvance(me());
	}

	@GetMapping("/organizer/advances")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> advances() {
		return Map.of("advances", eco.myAdvances(me()));
	}

	@PostMapping("/orders/{id}/drinks")
	@SuppressWarnings("unchecked")
	public Map<String, Object> drinksOrder(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return eco.addDrinks(me(), id, (List<Map<String, Object>>) body.get("items"));
	}

	@PostMapping("/gate/nfc")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR')")
	public Map<String, Object> nfc(@RequestBody Map<String, Object> body) {
		return scan.validateNfc(AuthUser.current(), str(body, "nfcUid"),
				body.get("gate") == null ? "Main" : body.get("gate").toString());
	}

	@PostMapping("/gate/mesh/push")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR')")
	@SuppressWarnings("unchecked")
	public Map<String, Object> meshPush(@RequestBody Map<String, Object> body) {
		return scan.meshPush(AuthUser.current(), (List<Map<String, Object>>) body.get("scans"));
	}

	@GetMapping("/gate/mesh/{eventId}")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR')")
	public Map<String, Object> meshPull(@PathVariable UUID eventId) {
		return scan.cache(AuthUser.current(), eventId);
	}

	private User me() {
		return auth.require(AuthUser.current().id());
	}

	private String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) return null;
		return body.get(key).toString();
	}
}
