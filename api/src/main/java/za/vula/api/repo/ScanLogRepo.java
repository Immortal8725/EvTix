package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ScanLog;

public interface ScanLogRepo extends JpaRepository<ScanLog, UUID> {
	List<ScanLog> findByEventIdOrderByScannedAtDesc(UUID eventId);
	List<ScanLog> findByEventIdAndScannedAtAfterOrderByScannedAtAsc(UUID eventId, OffsetDateTime after);
	java.util.Optional<ScanLog> findFirstByTicketIdAndResultOrderByScannedAtAsc(UUID ticketId, String result);
	long countByEventIdAndResult(UUID eventId, String result);
}
