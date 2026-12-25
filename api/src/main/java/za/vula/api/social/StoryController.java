package za.vula.api.social;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/stories")
public class StoryController {
	private final StoryService stories;

	public StoryController(StoryService stories) {
		this.stories = stories;
	}

	/** Public Home strip feed (listed in HttpAccess.PUBLIC_GET); signed-in viewers also get myReaction and isOwner. */
	@GetMapping
	public Map<String, Object> feed() {
		return stories.feed(AuthUser.optional().orElse(null));
	}

	@GetMapping("/mine")
	public Map<String, Object> mine() {
		return stories.mine(StoryService.member());
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody(required = false) StoryService.CreateStoryRequest req) {
		return stories.create(StoryService.member(), req);
	}

	@PatchMapping("/{id}/recurrence")
	public Map<String, Object> recurrence(@PathVariable UUID id, @RequestBody(required = false) StoryService.RecurrenceRequest req) {
		return stories.updateRecurrence(StoryService.member(), id, req);
	}

	@DeleteMapping("/{id}")
	public Map<String, Object> delete(@PathVariable UUID id) {
		return stories.delete(StoryService.member(), id);
	}

	@PostMapping("/{id}/view")
	public Map<String, Object> view(@PathVariable UUID id) {
		return stories.view(StoryService.member(), id);
	}

	@PostMapping("/{id}/react")
	public Map<String, Object> react(@PathVariable UUID id, @RequestBody(required = false) StoryService.ReactRequest req) {
		return stories.react(StoryService.member(), id, req == null ? null : req.emoji());
	}

	@GetMapping("/{id}/replies")
	public Map<String, Object> replies(@PathVariable UUID id) {
		return stories.replies(StoryService.member(), id);
	}

	@PostMapping("/{id}/replies")
	public Map<String, Object> reply(@PathVariable UUID id, @RequestBody(required = false) StoryService.ReplyRequest req) {
		return stories.reply(StoryService.member(), id, req == null ? null : req.body());
	}
}
