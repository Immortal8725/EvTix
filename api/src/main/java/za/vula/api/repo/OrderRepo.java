package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import za.vula.api.domain.Order;

public interface OrderRepo extends JpaRepository<Order, UUID> {
	List<Order> findByUserIdOrderByCreatedAtDesc(UUID userId);
	List<Order> findByEventIdOrderByCreatedAtDesc(UUID eventId);
	List<Order> findByStatusAndHoldExpiresAtBefore(String status, OffsetDateTime when);

	/** One page per reaper run so a backlog never ties up the scheduler. */
	List<Order> findTop200ByStatusAndHoldExpiresAtBeforeOrderByHoldExpiresAtAsc(String status, OffsetDateTime when);

	/** Everyone who has bought (or claimed) a ticket to any of this organiser's events. */
	@Query("select distinct o.userId from Order o where o.status in ('paid','claimed') and o.eventId in "
			+ "(select e.id from Event e where e.organizerId = :organizerId)")
	List<UUID> pastBuyerIds(@Param("organizerId") UUID organizerId);
}
