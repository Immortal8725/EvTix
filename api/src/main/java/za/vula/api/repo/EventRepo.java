package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import za.vula.api.domain.Event;

public interface EventRepo extends JpaRepository<Event, UUID> {
	Optional<Event> findBySlug(String slug);
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select e from Event e where e.id = :id")
	Optional<Event> lockForSeries(@Param("id") UUID id);
	List<Event> findByStatusOrderByStartDateTimeAsc(String status);
	List<Event> findByBigOnsaleTrue();
	List<Event> findByStatusAndStartDateTimeAfter(String status, java.time.OffsetDateTime when);
	List<Event> findByStatusAndStartDateTimeGreaterThanEqualOrderByStartDateTimeAsc(String status, java.time.OffsetDateTime when);
	List<Event> findByOrganizerIdOrderByStartDateTimeDesc(UUID organizerId);
	List<Event> findByVenueSlugAndStatusOrderByStartDateTimeAsc(String venueSlug, String status);
	List<Event> findByCountryAndStatusOrderByStartDateTimeAsc(String country, String status);
}
