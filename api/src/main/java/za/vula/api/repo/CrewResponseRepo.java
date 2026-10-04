package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.CrewResponse;

public interface CrewResponseRepo extends JpaRepository<CrewResponse, UUID> {
	List<CrewResponse> findByNeedIdOrderByCreatedAtAsc(UUID needId);
	List<CrewResponse> findByCrewIdOrderByCreatedAtDesc(UUID crewId);
	Optional<CrewResponse> findByNeedIdAndCrewId(UUID needId, UUID crewId);
}
