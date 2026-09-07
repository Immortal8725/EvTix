package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Payout;

public interface PayoutRepo extends JpaRepository<Payout, UUID> {
	List<Payout> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
}
