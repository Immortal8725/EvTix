package za.vula.api.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Ticket;

public interface TicketRepo extends JpaRepository<Ticket, UUID> {
	List<Ticket> findByUserIdOrderByCreatedAtDesc(UUID userId);
	List<Ticket> findByEventId(UUID eventId);
	List<Ticket> findByEventIdAndUserId(UUID eventId, UUID userId);
	List<Ticket> findByOrderId(UUID orderId);
	Optional<Ticket> findByBookingReference(String bookingReference);
	List<Ticket> findByEventIdAndStatus(UUID eventId, String status);
	Optional<Ticket> findByNfcUid(String nfcUid);
	boolean existsByEventIdAndUserIdAndStatusIn(UUID eventId, UUID userId, Collection<String> statuses);
	long countByEventIdAndStatus(UUID eventId, String status);

	/** Batch: tickets with a status per event, one grouped query. */
	@org.springframework.data.jpa.repository.Query("select t.eventId, count(t) from Ticket t where t.eventId in :ids and t.status = :status group by t.eventId")
	List<Object[]> countByEventIdsAndStatus(@org.springframework.data.repository.query.Param("ids") Collection<UUID> ids, @org.springframework.data.repository.query.Param("status") String status);

	List<Ticket> findByOrderIdIn(Collection<UUID> orderIds);
}
