package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OrganizerAdvance;

public interface OrganizerAdvanceRepo extends JpaRepository<OrganizerAdvance, UUID> {
	List<OrganizerAdvance> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
}
