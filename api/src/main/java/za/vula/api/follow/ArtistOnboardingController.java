package za.vula.api.follow;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class ArtistOnboardingController {
	private final AuthService auth;
	private final ArtistOnboardingService onboarding;

	public ArtistOnboardingController(AuthService auth, ArtistOnboardingService onboarding) {
		this.auth = auth;
		this.onboarding = onboarding;
	}

	record Application(String name, String bio, List<String> genres, String proofUrl) {}
	record Decision(String decision) {}

	@GetMapping("/artists/onboarding")
	public ResponseEntity<Map<String, Object>> mine() {
		return privateView(onboarding.mine(current()));
	}

	@PostMapping("/artists/onboarding")
	public ResponseEntity<Map<String, Object>> submit(@RequestBody Application body) {
		return privateView(onboarding.submit(current(), body.name(), body.bio(), body.genres(), body.proofUrl()));
	}

	@GetMapping("/admin/artists/onboarding")
	public ResponseEntity<List<Map<String, Object>>> pending() {
		return privateView(onboarding.pending(current()));
	}

	@PostMapping("/admin/artists/onboarding/{id}/decision")
	public ResponseEntity<Map<String, Object>> decide(@PathVariable UUID id, @RequestBody Decision body) {
		return privateView(onboarding.decide(current(), id, body.decision()));
	}

	private static <T> ResponseEntity<T> privateView(T data) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(data);
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}
}
