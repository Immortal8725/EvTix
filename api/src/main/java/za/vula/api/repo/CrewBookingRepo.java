package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.CrewBooking;

public interface CrewBookingRepo extends JpaRepository<CrewBooking, UUID> {
	List<CrewBooking> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
	List<CrewBooking> findByCrewIdOrderByCreatedAtDesc(UUID crewId);
	List<CrewBooking> findByNeedId(UUID needId);
	boolean existsByEventIdAndCrewIdAndRoleAndShiftAndStatus(UUID eventId, UUID crewId, String role, String shift, String status);
}
