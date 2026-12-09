package za.vula.api.follow;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.User;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

@RestController
@RequestMapping("/api/v1")
public class FollowController {
	private final FollowService follows;
	private final ArtistService artists;
	private final WallService wall;
	private final AuthService auth;
	private final CatalogService catalog;
	private final OrganizerRepo organizers;

	public FollowController(FollowService follows, ArtistService artists, WallService wall, AuthService auth, CatalogService catalog,
			OrganizerRepo organizers) {
		this.follows = follows;
		this.artists = artists;
		this.wall = wall;
		this.auth = auth;
		this.catalog = catalog;
		this.organizers = organizers;
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	private User viewer() {
		return AuthUser.optional().map(a -> auth.require(a.id())).orElse(null);
	}

	// Public (listed in HttpAccess.PUBLIC_GET as /api/v1/profiles/**)
	@GetMapping("/profiles/{kind}/{slug}")
	public Map<String, Object> profile(@PathVariable String kind, @PathVariable String slug) {
		Map<String, Object> out = new java.util.LinkedHashMap<>(follows.publicProfile(kind, slug, viewer()));
		out.put("wall", wall.wall((String) out.get("kind"), (UUID) out.get("id")));
		return out;
	}

	@GetMapping("/profiles/sitemap")
	public List<Map<String, Object>> sitemap() {
		return follows.sitemap();
	}

	@GetMapping("/profiles/artists/search")
	public List<Map<String, Object>> searchArtists(@RequestParam(required = false) String q) {
		return artists.search(q);
	}

	@PostMapping("/profiles/{kind}/{id}/follow")
	public Map<String, Object> follow(@PathVariable String kind, @PathVariable UUID id) {
		return follows.follow(current(), kind, id, true);
	}

	@DeleteMapping("/profiles/{kind}/{id}/follow")
	public Map<String, Object> unfollow(@PathVariable String kind, @PathVariable UUID id) {
		return follows.follow(current(), kind, id, false);
	}

	@GetMapping("/following/{kind}/{id}/alerts")
	public Map<String, Object> alerts(@PathVariable String kind, @PathVariable UUID id) {
		return follows.settings(current(), kind, id);
	}

	@PutMapping("/following/{kind}/{id}/alerts")
	public Map<String, Object> saveAlerts(@PathVariable String kind, @PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return follows.saveSettings(current(), kind, id, body);
	}

	@GetMapping("/following")
	public Map<String, Object> following() {
		User user = current();
		Map<String, Object> result = new java.util.LinkedHashMap<>(follows.following(user));
		result.put("posts", wall.followedUpdates(user));
		return result;
	}

	/** Public line-up on the event page (covered by /api/v1/events/** in PUBLIC_GET). */
	@GetMapping("/events/{id}/lineup")
	public Map<String, Object> publicLineup(@PathVariable UUID id) {
		return follows.publicLineup(id);
	}

	// Artists
	@PostMapping("/artists")
	public Map<String, Object> createArtist(@RequestBody Map<String, Object> body) {
		return artists.create(current(), body);
	}

	@PutMapping("/artists/{id}")
	public Map<String, Object> updateArtist(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return artists.update(current(), id, body);
	}

	@PostMapping(value = "/artists/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> artistPhoto(@PathVariable UUID id, @RequestParam("file") MultipartFile file) throws IOException {
		return artists.photo(current(), id, file.getBytes());
	}

	@PostMapping("/artists/{id}/claim")
	public Map<String, Object> claim(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return artists.claim(current(), id, (String) body.get("note"));
	}

	@GetMapping("/admin/artists/claims")
	public List<Map<String, Object>> claims() {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return artists.claims();
	}

	@PostMapping("/admin/artists/{id}/verify")
	public Map<String, Object> verify(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		AccessPolicy.requireSuperAdmin(AuthUser.current());
		return artists.verify(current(), id, !"reject".equals(body.get("decision")));
	}

	// Organiser tools
	@GetMapping("/organizer/events/{id}/lineup")
	public Map<String, Object> lineup(@PathVariable UUID id) {
		Event e = catalog.owned(current(), id);
		Map<String, Object> m = new java.util.HashMap<>(follows.lineup(e.getId()));
		m.putAll(follows.presaleView(e.getId()));
		return m;
	}

	@PutMapping("/organizer/events/{id}/lineup")
	public Map<String, Object> setLineup(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Event e = catalog.owned(current(), id);
		return follows.setLineup(e, (List<?>) body.get("artistIds"), (String) body.get("venueSlug"));
	}

	@GetMapping("/organizer/events/{id}/follower-presale")
	public Map<String, Object> getPresale(@PathVariable UUID id) {
		return follows.presaleView(catalog.owned(current(), id).getId());
	}

	@PutMapping("/organizer/events/{id}/follower-presale")
	public Map<String, Object> presale(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Event e = catalog.owned(current(), id);
		return follows.setPresale(e.getId(), time(body.get("followerPresaleAt")), time(body.get("publicSaleAt")));
	}

	private static OffsetDateTime time(Object v) {
		if (v == null || String.valueOf(v).isBlank()) return null;
		try {
			return OffsetDateTime.parse(String.valueOf(v));
		} catch (RuntimeException e) {
			throw ApiException.bad("Use a full date and time with a zone, like 2026-11-01T10:00:00+02:00");
		}
	}

	@GetMapping("/organizer/followers")
	public Map<String, Object> growth(@RequestParam(defaultValue = "30") int days) {
		User u = current();
		Organizer o = organizers.findByUserId(u.getId()).orElseThrow(() -> ApiException.forbidden("Organisers only"));
		Map<String, Object> m = new java.util.LinkedHashMap<>(follows.growth(o.getId(), days));
		if (o.getSlug() == null || o.getSlug().isBlank()) {
			String base = FollowRules.slug(o.getBusinessName() == null ? "organiser" : o.getBusinessName());
			o.setSlug((base.isBlank() ? "organiser" : base) + "-" + o.getId().toString().substring(0, 8));
			organizers.save(o);
		}
		m.put("slug", o.getSlug());
		m.put("organizerId", o.getId());
		m.put("name", o.getBusinessName());
		return m;
	}

	// Wall (owner posts; fans report)
	@PostMapping("/profiles/{kind}/{id}/wall/updates")
	public Map<String, Object> postUpdate(@PathVariable String kind, @PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return wall.addUpdate(current(), kind, id, body);
	}

	@PostMapping("/profiles/{kind}/{id}/wall")
	public Map<String, Object> addEmbed(@PathVariable String kind, @PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return wall.addEmbed(current(), kind, id, body);
	}

	@PostMapping(value = "/profiles/{kind}/{id}/wall/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Map<String, Object> upload(@PathVariable String kind, @PathVariable UUID id, @RequestParam("video") MultipartFile video,
			@RequestParam("poster") MultipartFile poster, @RequestParam(value = "durationSeconds", required = false) Integer seconds,
			@RequestParam(value = "caption", required = false) String caption, @RequestParam(value = "eventId", required = false) String eventId)
			throws IOException {
		if (video.getSize() > WallRules.MAX_BYTES) throw ApiException.bad("Videos can be at most 50 MB");
		return wall.upload(current(), kind, id, video.getBytes(), poster.getBytes(), seconds, caption, eventId);
	}

	@DeleteMapping("/wall/{postId}")
	public Map<String, Object> deletePost(@PathVariable UUID postId) {
		return wall.delete(current(), postId);
	}

	@PostMapping("/wall/{postId}/report")
	public Map<String, Object> report(@PathVariable UUID postId, @RequestBody Map<String, Object> body) {
		return wall.report(current(), postId, (String) body.get("reason"));
	}

	@GetMapping("/admin/wall/reports")
	public List<Map<String, Object>> reported() {
		AccessPolicy.requireAdmin(AuthUser.current());
		return wall.reported();
	}

	@PostMapping("/admin/wall/{postId}/takedown")
	public Map<String, Object> takedown(@PathVariable UUID postId, @RequestBody Map<String, Object> body) {
		AccessPolicy.requireAdmin(AuthUser.current());
		return wall.takedown(current(), postId, !"restore".equals(body.get("action")), (String) body.get("reason"));
	}
}
