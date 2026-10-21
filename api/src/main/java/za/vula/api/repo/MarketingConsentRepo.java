package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.MarketingConsent;

public interface MarketingConsentRepo extends JpaRepository<MarketingConsent, UUID> {
	List<MarketingConsent> findByUserIdOrderByUpdatedAtDesc(UUID userId);
	List<MarketingConsent> findByOrganizerId(UUID organizerId);
	Optional<MarketingConsent> findByUserIdAndOrganizerIdAndChannel(UUID userId, UUID organizerId, String channel);
	Optional<MarketingConsent> findByUserIdAndOrganizerIdIsNullAndChannel(UUID userId, String channel);
}
