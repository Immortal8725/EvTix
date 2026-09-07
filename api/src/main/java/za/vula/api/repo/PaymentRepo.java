package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Payment;

public interface PaymentRepo extends JpaRepository<Payment, UUID> {
	List<Payment> findByOrderId(UUID orderId);

	java.util.Optional<Payment> findByProviderRef(String providerRef);
}
