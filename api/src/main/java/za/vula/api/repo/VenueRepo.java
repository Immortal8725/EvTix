package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Venue;

public interface VenueRepo extends JpaRepository<Venue, UUID> {
	Optional<Venue> findBySlug(String slug);
	List<Venue> findByOrganizerId(UUID organizerId);
}
