package za.vula.api.social;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/messages")
public class DmController {
	private final DmService dms;

	public DmController(DmService dms) {
		this.dms = dms;
	}

	private static UUID actorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account"));
	}

	@GetMapping("/threads")
	public Map<String, Object> listThreads() {
		return dms.listThreads(actorId());
	}

	@PostMapping("/threads")
	public Map<String, Object> startThread(@RequestBody DmService.StartThreadRequest req) {
		return dms.startOrFindThread(actorId(), req.handle());
	}

	@PostMapping("/threads/{id}/accept")
	public Map<String, Object> accept(@PathVariable UUID id) {
		return dms.acceptRequest(actorId(), id);
	}

	@PostMapping("/threads/{id}/decline")
	public Map<String, Object> decline(@PathVariable UUID id) {
		return dms.declineRequest(actorId(), id);
	}

	@GetMapping("/threads/{id}")
	public Map<String, Object> thread(@PathVariable UUID id) {
		return dms.getThread(actorId(), id);
	}

	@PostMapping("/threads/{id}")
	public Map<String, Object> send(@PathVariable UUID id, @RequestBody DmService.SendMessageRequest req) {
		return dms.sendMessage(actorId(), id, req);
	}
}
