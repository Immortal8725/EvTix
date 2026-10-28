package za.vula.api.repo;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import za.vula.api.domain.TicketType;

public interface TicketTypeRepo extends JpaRepository<TicketType, UUID> {
	List<TicketType> findByEventIdAndActiveTrueOrderBySortOrderAsc(UUID eventId);
	List<TicketType> findByEventIdOrderBySortOrderAsc(UUID eventId);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@org.springframework.data.jpa.repository.QueryHints(@jakarta.persistence.QueryHint(name = "jakarta.persistence.lock.timeout", value = "5000"))
	@Query("select t from TicketType t where t.id = :id")
	Optional<TicketType> lockById(UUID id);

	List<TicketType> findByEventIdInAndActiveTrueOrderBySortOrderAsc(java.util.Collection<UUID> eventIds);

	List<TicketType> findByEventIdIn(java.util.Collection<UUID> eventIds);
}
