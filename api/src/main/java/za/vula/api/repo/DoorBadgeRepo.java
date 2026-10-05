package za.vula.api.repo;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.DoorBadge;

public interface DoorBadgeRepo extends JpaRepository<DoorBadge, UUID> {
}
