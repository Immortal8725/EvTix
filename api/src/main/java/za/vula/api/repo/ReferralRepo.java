package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Referral;

public interface ReferralRepo extends JpaRepository<Referral, UUID> {
	List<Referral> findByReferrerIdOrderByCreatedAtDesc(UUID referrerId);
	Optional<Referral> findByRefereeId(UUID refereeId);
	boolean existsByRefereeIdAndStatus(UUID refereeId, String status);
}
