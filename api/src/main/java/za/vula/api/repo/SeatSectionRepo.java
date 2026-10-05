package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.SeatSection;

public interface SeatSectionRepo extends JpaRepository<SeatSection, UUID> {
	List<SeatSection> findByEventIdOrderBySortOrderAsc(UUID eventId);

	Optional<SeatSection> findByTicketTypeId(UUID ticketTypeId);

	void deleteByEventId(UUID eventId);
}
