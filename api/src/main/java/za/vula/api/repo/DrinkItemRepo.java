package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.DrinkItem;

public interface DrinkItemRepo extends JpaRepository<DrinkItem, UUID> {
	List<DrinkItem> findByEventIdAndActiveTrue(UUID eventId);
}
