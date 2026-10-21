package za.vula.api.privacy;

import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.MarketingConsent;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.User;
import za.vula.api.repo.MarketingConsentRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;

@Service
public class ConsentService {
	private final MarketingConsentRepo consents;
	private final OrganizerRepo organizers;
	private final OrderRepo orders;

	public ConsentService(MarketingConsentRepo consents, OrganizerRepo organizers, OrderRepo orders) {
		this.consents = consents;
		this.organizers = organizers;
		this.orders = orders;
	}

	/** organizerId null = Azantix cross-promotion. */
	@Transactional
	public Map<String, Object> set(User user, UUID organizerId, boolean granted, String source) {
		String wording;
		MarketingConsent c;
		if (organizerId == null) {
			wording = ConsentRules.WORDING_AZANTIX;
			c = consents.findByUserIdAndOrganizerIdIsNullAndChannel(user.getId(), "whatsapp").orElseGet(MarketingConsent::new);
		} else {
			Organizer o = organizers.findById(organizerId).orElseThrow(() -> ApiException.notFound("Organiser not found"));
			wording = String.format(ConsentRules.WORDING_ORGANISER, o.getBusinessName());
			c = consents.findByUserIdAndOrganizerIdAndChannel(user.getId(), organizerId, "whatsapp").orElseGet(MarketingConsent::new);
		}
		c.setUserId(user.getId());
		c.setOrganizerId(organizerId);
		c.setChannel("whatsapp");
		c.setStatus(ConsentRules.status(granted));
		c.setSource(ConsentRules.source(source));
		c.setWording(wording);
		c.setUpdatedAt(OffsetDateTime.now());
		consents.save(c);
		return view(c);
	}

	@Transactional
	public void fromCheckout(User user, UUID organizerId, Boolean optIn) {
		if (optIn == null) return; // not asked: keep whatever they said before
		set(user, organizerId, optIn, "checkout");
	}

	public List<Map<String, Object>> mine(User user) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (MarketingConsent c : consents.findByUserIdOrderByUpdatedAtDesc(user.getId())) out.add(view(c));
		return out;
	}

	/** Filters an organiser's audience to the people POPIA lets them message. */
	public List<User> allowed(UUID organizerId, Collection<User> people) {
		Map<UUID, String> status = new HashMap<>();
		consents.findByOrganizerId(organizerId).forEach(c -> status.put(c.getUserId(), c.getStatus()));
		Set<UUID> customers = new HashSet<>(orders.pastBuyerIds(organizerId));
		return people.stream().filter(u -> ConsentRules.mayMessage(status.get(u.getId()), customers.contains(u.getId()))).toList();
	}

	/** Counts only, for the organiser's audience card. Never names or numbers. */
	public Map<String, Object> organiserSummary(UUID organizerId) {
		long granted = 0, withdrawn = 0;
		for (MarketingConsent c : consents.findByOrganizerId(organizerId)) {
			if ("granted".equals(c.getStatus())) granted++;
			else withdrawn++;
		}
		return Map.of("optedIn", granted, "optedOut", withdrawn, "pastCustomers", orders.pastBuyerIds(organizerId).size());
	}

	private Map<String, Object> view(MarketingConsent c) {
		Map<String, Object> m = new HashMap<>();
		m.put("organizerId", c.getOrganizerId());
		m.put("organizer", c.getOrganizerId() == null ? "Azantix" :
				organizers.findById(c.getOrganizerId()).map(Organizer::getBusinessName).orElse(""));
		m.put("channel", c.getChannel());
		m.put("status", c.getStatus());
		m.put("source", c.getSource());
		m.put("wording", c.getWording());
		m.put("updatedAt", c.getUpdatedAt());
		return m;
	}
}
