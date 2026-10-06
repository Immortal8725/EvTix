package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Organizer;

public interface OrganizerRepo extends JpaRepository<Organizer, UUID> {
	Optional<Organizer> findByUserId(UUID userId);
	Optional<Organizer> findBySlug(String slug);
	List<Organizer> findByStatus(String status);
}
