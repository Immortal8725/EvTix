package za.vula.api.social;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1")
public class DmController {
	private final DmService dms;

	public DmController(DmService dms) {
		this.dms = dms;
	}

	private static UUID actorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account"));
	}

	@GetMapping({"/messages/notes", "/dm/notes"})
	public Map<String, Object> listNotes() {
		return dms.listNotes(actorId());
	}

	@GetMapping("/messages/threads")
	public Map<String, Object> listThreads() {
		return dms.listThreads(actorId());
	}

	@PostMapping("/messages/threads")
	public Map<String, Object> startThread(@RequestBody DmService.StartThreadRequest req) {
		return dms.startOrFindThread(actorId(), req.handle());
	}

	@PostMapping("/messages/threads/{id}/accept")
	public Map<String, Object> accept(@PathVariable UUID id) {
		return dms.acceptRequest(actorId(), id);
	}

	@PostMapping("/messages/threads/{id}/decline")
	public Map<String, Object> decline(@PathVariable UUID id) {
		return dms.declineRequest(actorId(), id);
	}

	@GetMapping("/messages/threads/{id}")
	public Map<String, Object> thread(@PathVariable UUID id) {
		return dms.getThread(actorId(), id);
	}

	@PostMapping("/messages/threads/{id}")
	public Map<String, Object> send(@PathVariable UUID id, @RequestBody DmService.SendMessageRequest req) {
		return dms.sendMessage(actorId(), id, req);
	}
}
