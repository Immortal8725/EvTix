package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.NotificationLog;

public interface NotificationRepo extends JpaRepository<NotificationLog, UUID> {
	List<NotificationLog> findByUserIdOrderBySentAtDesc(UUID userId);
	List<NotificationLog> findTop40ByOrderBySentAtDesc();
}
