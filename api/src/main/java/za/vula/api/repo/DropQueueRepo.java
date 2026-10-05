package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import za.vula.api.domain.DropQueueEntry;

public interface DropQueueRepo extends JpaRepository<DropQueueEntry, UUID> {
	List<DropQueueEntry> findByEventIdOrderByPositionAsc(UUID eventId);

	Optional<DropQueueEntry> findByEventIdAndUserId(UUID eventId, UUID userId);

	@Query("select coalesce(max(d.position), 0) from DropQueueEntry d where d.eventId = :eventId")
	int maxPosition(UUID eventId);
}
