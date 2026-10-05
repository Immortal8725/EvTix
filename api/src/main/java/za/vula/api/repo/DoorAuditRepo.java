package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.DoorAudit;

public interface DoorAuditRepo extends JpaRepository<DoorAudit, UUID> {
	List<DoorAudit> findByEventIdOrderByCreatedAtDesc(UUID eventId);
}
