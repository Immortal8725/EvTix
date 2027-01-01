package za.vula.api.shop;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class PostAudienceController {
	private final PostAudienceService audience;

	public PostAudienceController(PostAudienceService audience) {
		this.audience = audience;
	}

	/** Direct link to one post. 404 when the viewer is not allowed to see it. */
	@GetMapping({"/posts/{id}", "/social/posts/{id}"})
	public Map<String, Object> get(@PathVariable UUID id) {
		UUID viewer = AuthUser.optional().map(AuthUser::id).orElse(null);
		return audience.getPost(id, viewer);
	}

	/** Author changes who can see a post later. */
	@PutMapping({"/posts/{id}/audience", "/social/posts/{id}/audience"})
	public Map<String, Object> change(@PathVariable UUID id, @RequestBody PostAudienceService.AudienceRequest req) {
		return audience.changeAudience(id, AuthUser.current().id(), req);
	}

	@GetMapping("/me/post-audience")
	public Map<String, Object> settings() {
		return audience.settings(AuthUser.current().id());
	}

	@PutMapping("/me/post-audience/default")
	public Map<String, Object> setDefault(@RequestBody PostAudienceService.AudienceRequest req) {
		return audience.setDefault(AuthUser.current().id(), req);
	}
}
