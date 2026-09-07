package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Event;

public interface EventRepo extends JpaRepository<Event, UUID> {
	Optional<Event> findBySlug(String slug);
	List<Event> findByStatusOrderByStartDateTimeAsc(String status);
	List<Event> findByOrganizerIdOrderByStartDateTimeDesc(UUID organizerId);
	List<Event> findByVenueSlugAndStatusOrderByStartDateTimeAsc(String venueSlug, String status);
	List<Event> findByCountryAndStatusOrderByStartDateTimeAsc(String country, String status);
}
