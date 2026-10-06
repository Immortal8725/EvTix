package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OrganizerFollow;

public interface OrganizerFollowRepo extends JpaRepository<OrganizerFollow, UUID> {
	Optional<OrganizerFollow> findByUserIdAndOrganizerId(UUID userId, UUID organizerId);
	long countByOrganizerId(UUID organizerId);
	List<OrganizerFollow> findByOrganizerId(UUID organizerId);
	boolean existsByUserIdAndOrganizerId(UUID userId, UUID organizerId);
}
