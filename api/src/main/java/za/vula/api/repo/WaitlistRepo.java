package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.WaitlistEntry;

public interface WaitlistRepo extends JpaRepository<WaitlistEntry, UUID> {
	List<WaitlistEntry> findByTicketTypeIdAndStatusOrderByPositionAsc(UUID ticketTypeId, String status);
	Optional<WaitlistEntry> findByUserIdAndTicketTypeIdAndStatus(UUID userId, UUID ticketTypeId, String status);
	long countByTicketTypeIdAndStatus(UUID ticketTypeId, String status);
	List<WaitlistEntry> findByUserIdOrderByCreatedAtDesc(UUID userId);
	List<WaitlistEntry> findByTicketTypeIdAndStatusAndFlashWindowExpiresAfter(UUID ticketTypeId, String status, java.time.OffsetDateTime when);
	List<WaitlistEntry> findByStatusAndFlashWindowExpiresBefore(String status, java.time.OffsetDateTime when);
}
