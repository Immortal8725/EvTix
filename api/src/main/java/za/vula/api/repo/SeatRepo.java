package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import za.vula.api.domain.Seat;

public interface SeatRepo extends JpaRepository<Seat, UUID> {
	List<Seat> findByEventIdOrderByRowLabelAscSeatNumberAsc(UUID eventId);

	List<Seat> findBySectionIdOrderByRowLabelAscSeatNumberAsc(UUID sectionId);

	List<Seat> findByHoldOrderId(UUID holdOrderId);

	boolean existsByEventIdAndStatus(UUID eventId, String status);

	void deleteByEventId(UUID eventId);

	@Modifying(clearAutomatically = true, flushAutomatically = true)
	@Query("""
			update Seat s set s.status = 'held', s.holdOrderId = :orderId, s.holdExpiresAt = :exp
			where s.id = :id and s.eventId = :eventId
			and (s.status = 'available' or (s.status = 'held' and s.holdExpiresAt is not null and s.holdExpiresAt <= :now))
			""")
	int holdIfFree(UUID id, UUID eventId, UUID orderId, OffsetDateTime exp, OffsetDateTime now);

	@Modifying(clearAutomatically = true, flushAutomatically = true)
	@Query("""
			update Seat s set s.status = 'sold', s.holdOrderId = :orderId, s.holdExpiresAt = null
			where s.id = :id and s.eventId = :eventId
			and (s.status = 'available' or (s.status = 'held' and s.holdExpiresAt is not null and s.holdExpiresAt <= :now))
			""")
	int sellIfFree(UUID id, UUID eventId, UUID orderId, OffsetDateTime now);
}
