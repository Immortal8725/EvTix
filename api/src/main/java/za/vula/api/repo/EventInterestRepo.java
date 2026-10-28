package za.vula.api.repo;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.EventInterest;

public interface EventInterestRepo extends JpaRepository<EventInterest, UUID> {
	Optional<EventInterest> findByEventIdAndUserId(UUID eventId, UUID userId);

	long countByEventId(UUID eventId);

	boolean existsByEventIdAndUserId(UUID eventId, UUID userId);

	/** Batch: interest count per event, one query for a whole list (avoids N+1 on /events). */
	@org.springframework.data.jpa.repository.Query("select i.eventId, count(i) from EventInterest i where i.eventId in :ids group by i.eventId")
	java.util.List<Object[]> countByEventIds(@org.springframework.data.repository.query.Param("ids") java.util.Collection<UUID> ids);

	@org.springframework.data.jpa.repository.Query("select i.eventId from EventInterest i where i.userId = :userId and i.eventId in :ids")
	java.util.List<UUID> eventIdsForUser(@org.springframework.data.repository.query.Param("userId") UUID userId, @org.springframework.data.repository.query.Param("ids") java.util.Collection<UUID> ids);
}
