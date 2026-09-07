package za.vula.api.repo;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.PromoRedemption;

public interface PromoRedemptionRepo extends JpaRepository<PromoRedemption, UUID> {
	boolean existsByPromoIdAndUserId(UUID promoId, UUID userId);
}
