package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.CampusCode;

public interface CampusCodeRepo extends JpaRepository<CampusCode, UUID> {
	Optional<CampusCode> findTopByUserIdAndUsedFalseOrderByCreatedAtDesc(UUID userId);

	Optional<CampusCode> findTopByUserIdOrderByCreatedAtDesc(UUID userId);

	long countByUserIdAndCreatedAtAfter(UUID userId, OffsetDateTime after);
}
