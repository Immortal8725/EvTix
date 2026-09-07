package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OrderAddon;

public interface OrderAddonRepo extends JpaRepository<OrderAddon, UUID> {
	List<OrderAddon> findByOrderId(UUID orderId);
}
