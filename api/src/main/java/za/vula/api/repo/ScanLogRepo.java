package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ScanLog;

public interface ScanLogRepo extends JpaRepository<ScanLog, UUID> {
	List<ScanLog> findByEventIdOrderByScannedAtDesc(UUID eventId);
	long countByEventIdAndResult(UUID eventId, String result);
}
