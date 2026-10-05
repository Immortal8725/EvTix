package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.EmbedOrigin;

public interface EmbedOriginRepo extends JpaRepository<EmbedOrigin, UUID> {
	List<EmbedOrigin> findByEventIdOrderByOriginAsc(UUID eventId);

	void deleteByEventId(UUID eventId);
}
