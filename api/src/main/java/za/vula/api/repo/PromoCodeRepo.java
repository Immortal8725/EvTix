package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.PromoCode;

public interface PromoCodeRepo extends JpaRepository<PromoCode, UUID> {
	Optional<PromoCode> findByCodeIgnoreCase(String code);
	List<PromoCode> findByOrganizerIdOrderByCreatedAtDesc(UUID organizerId);
	List<PromoCode> findByEventIdOrderByCreatedAtDesc(UUID eventId);
}
