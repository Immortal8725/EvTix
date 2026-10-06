package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.MemoryPost;

public interface MemoryPostRepo extends JpaRepository<MemoryPost, UUID> {
	List<MemoryPost> findByEventIdOrderByCreatedAtDesc(UUID eventId);
	List<MemoryPost> findByEventIdAndStatusOrderByCreatedAtDesc(UUID eventId, String status);
}
