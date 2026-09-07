package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ServiceVendor;

public interface ServiceVendorRepo extends JpaRepository<ServiceVendor, UUID> {
	Optional<ServiceVendor> findByUserId(UUID userId);
	List<ServiceVendor> findByTrade(String trade);
}
