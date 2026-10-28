package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OrderItem;

public interface OrderItemRepo extends JpaRepository<OrderItem, UUID> {
	List<OrderItem> findByOrderId(UUID orderId);

	List<OrderItem> findByOrderIdIn(java.util.Collection<UUID> orderIds);
}
