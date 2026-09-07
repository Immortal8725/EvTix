package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ServiceBid;

public interface ServiceBidRepo extends JpaRepository<ServiceBid, UUID> {
	List<ServiceBid> findByJobIdOrderByAmountAsc(UUID jobId);
}
