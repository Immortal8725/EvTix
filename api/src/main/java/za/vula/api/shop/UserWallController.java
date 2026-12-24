package za.vula.api.shop;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/users")
public class UserWallController {
	private final SocialPostService posts;

	public UserWallController(SocialPostService posts) {
		this.posts = posts;
	}

	@GetMapping("/{handle}/wall")
	public Map<String, Object> userWall(@PathVariable String handle) {
		UUID viewerId = AuthUser.optional().map(AuthUser::id).orElse(null);
		return posts.getUserWall(handle, viewerId);
	}
}
