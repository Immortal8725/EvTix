package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ServiceMilestone;

public interface ServiceMilestoneRepo extends JpaRepository<ServiceMilestone, UUID> {
	List<ServiceMilestone> findByJobIdOrderByCreatedAtAsc(UUID jobId);
}
