package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.CrewNeed;

public interface CrewNeedRepo extends JpaRepository<CrewNeed, UUID> {
	List<CrewNeed> findByStatusOrderByCreatedAtDesc(String status);
	List<CrewNeed> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
	List<CrewNeed> findByEventIdAndRoleAndShiftAndStatus(UUID eventId, String role, String shift, String status);
}
