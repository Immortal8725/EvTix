package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OpsAlert;

public interface OpsAlertRepo extends JpaRepository<OpsAlert, UUID> {
	List<OpsAlert> findTop50ByOrderByCreatedAtDesc();
}
