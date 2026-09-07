package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ServiceJob;

public interface ServiceJobRepo extends JpaRepository<ServiceJob, UUID> {
	List<ServiceJob> findByStatusOrderByCreatedAtDesc(String status);
	List<ServiceJob> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
}
