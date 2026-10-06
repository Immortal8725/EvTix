package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.TrackingLink;

public interface TrackingLinkRepo extends JpaRepository<TrackingLink, UUID> {
	List<TrackingLink> findByEventIdOrderByCreatedAtDesc(UUID eventId);
	Optional<TrackingLink> findByEventIdAndCodeIgnoreCase(UUID eventId, String code);
}
