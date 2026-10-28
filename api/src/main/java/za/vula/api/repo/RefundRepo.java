package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Refund;

public interface RefundRepo extends JpaRepository<Refund, UUID> {
	List<Refund> findByOrderId(UUID orderId);
	List<Refund> findByStatus(String status);

	List<Refund> findByOrderIdIn(java.util.Collection<UUID> orderIds);
}
