package za.vula.api.organizer.tier;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/organizer")
public class OrganizerTierController {
	private final OrganizerTierService tiers;

	public OrganizerTierController(OrganizerTierService tiers) {
		this.tiers = tiers;
	}

	/** Public plan comparison (listed in HttpAccess.PUBLIC_GET). */
	@GetMapping("/tiers/plans")
	public Map<String, Object> plans() {
		return tiers.listPlans();
	}

	@GetMapping("/tiers/me")
	public Map<String, Object> me() {
		AuthUser user = AuthUser.current();
		return tiers.getMyTier(user.id());
	}

	@PostMapping("/tiers/checkout")
	public Map<String, Object> checkout(@RequestBody OrganizerTierService.CheckoutRequest req) {
		AuthUser user = AuthUser.current();
		return tiers.initiateCheckout(user.id(), req);
	}

	@GetMapping("/insights")
	public OrganizerTierRules.OrganizerInsightsResponse insights(
			@RequestParam(required = false) String city) {
		AuthUser user = AuthUser.current();
		return tiers.getInsights(user.id(), city);
	}
}
