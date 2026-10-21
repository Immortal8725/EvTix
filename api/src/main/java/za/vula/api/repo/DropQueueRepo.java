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

	long countByEventIdAndStatus(UUID eventId, String status);

	@Query("select count(d) from DropQueueEntry d where d.eventId = :eventId and d.status = 'waiting' and d.position < :position")
	long countAhead(UUID eventId, int position);

	List<DropQueueEntry> findByEventIdAndStatusOrderByPositionAsc(UUID eventId, String status, org.springframework.data.domain.Pageable page);

	@org.springframework.data.jpa.repository.Modifying
	@Query("update DropQueueEntry d set d.status = 'expired' where d.eventId = :eventId and d.status = 'admitted' and d.admitExpiresAt < :now")
	int expireAdmitted(UUID eventId, java.time.OffsetDateTime now);

	@org.springframework.data.jpa.repository.Modifying
	@Query("update DropQueueEntry d set d.status = 'admitted', d.admittedAt = :now, d.admitExpiresAt = :until where d.id in :ids and d.status = 'waiting'")
	int admitIds(List<UUID> ids, java.time.OffsetDateTime now, java.time.OffsetDateTime until);

	@Query("select count(d) from DropQueueEntry d where d.status = 'waiting'")
	long totalWaiting();
}
