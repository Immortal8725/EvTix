package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Order;

public interface OrderRepo extends JpaRepository<Order, UUID> {
	List<Order> findByUserIdOrderByCreatedAtDesc(UUID userId);
	List<Order> findByEventIdOrderByCreatedAtDesc(UUID eventId);
	List<Order> findByStatusAndHoldExpiresAtBefore(String status, OffsetDateTime when);
}
