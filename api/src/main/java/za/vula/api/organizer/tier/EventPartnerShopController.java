package za.vula.api.organizer.tier;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/events/{eventId}/partner-shops")
public class EventPartnerShopController {
	private final OrganizerTierService tiers;

	public EventPartnerShopController(OrganizerTierService tiers) {
		this.tiers = tiers;
	}

	/** Public list of partner shops attached to an event (covered by /api/v1/events/**). */
	@GetMapping
	public Map<String, Object> list(@PathVariable UUID eventId) {
		List<Map<String, Object>> shops = tiers.listPartnerShops(eventId);
		return Map.of("eventId", eventId.toString(), "shops", shops, "total", shops.size());
	}

	@PostMapping
	public Map<String, Object> attach(
			@PathVariable UUID eventId,
			@RequestBody OrganizerTierService.AttachPartnerShopRequest req) {
		AuthUser user = AuthUser.current();
		return tiers.attachPartnerShop(user.id(), user.isAdmin(), eventId, req == null ? null : req.shopId());
	}

	@DeleteMapping("/{shopId}")
	public Map<String, Object> detach(
			@PathVariable UUID eventId,
			@PathVariable UUID shopId) {
		AuthUser user = AuthUser.current();
		return tiers.detachPartnerShop(user.id(), user.isAdmin(), eventId, shopId);
	}
}
