package za.vula.api.repo;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.EventInterest;

public interface EventInterestRepo extends JpaRepository<EventInterest, UUID> {
	Optional<EventInterest> findByEventIdAndUserId(UUID eventId, UUID userId);

	long countByEventId(UUID eventId);

	boolean existsByEventIdAndUserId(UUID eventId, UUID userId);
}
