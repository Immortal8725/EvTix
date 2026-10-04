package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.NotificationLog;

public interface NotificationRepo extends JpaRepository<NotificationLog, UUID> {
	List<NotificationLog> findByUserIdOrderBySentAtDesc(UUID userId);
	List<NotificationLog> findTop40ByOrderBySentAtDesc();
	long countByUserIdAndChannelAndTemplateStartingWithAndSentAtAfter(UUID userId, String channel, String template,
			OffsetDateTime after);
	boolean existsByUserIdAndChannelAndTemplateAndSentAtAfter(UUID userId, String channel, String template,
			OffsetDateTime after);
}
