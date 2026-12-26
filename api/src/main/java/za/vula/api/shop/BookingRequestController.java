package za.vula.api.shop;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/booking-requests")
public class BookingRequestController {
	private final BookingRequestService bookings;

	public BookingRequestController(BookingRequestService bookings) {
		this.bookings = bookings;
	}

	private static UUID actorId() {
		return AuthUser.optional().filter(u -> u.staffId() == null).map(AuthUser::id)
				.orElseThrow(() -> ApiException.unauthorized("Sign in with your own Azantix account"));
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody BookingRequestService.CreateBookingRequest req) {
		return bookings.create(actorId(), req);
	}

	@GetMapping
	public Map<String, Object> list(
			@RequestParam(required = false) UUID peerUserId,
			@RequestParam(required = false) UUID shopId) {
		return bookings.list(actorId(), peerUserId, shopId);
	}

	@PostMapping("/{id}/respond")
	public Map<String, Object> respond(
			@PathVariable UUID id,
			@RequestBody BookingRequestService.RespondBookingRequest req) {
		return bookings.respond(actorId(), id, req);
	}
}
