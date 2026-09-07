package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Stokvel;

public interface StokvelRepo extends JpaRepository<Stokvel, UUID> {
	List<Stokvel> findByLeaderIdOrderByCreatedAtDesc(UUID leaderId);
	List<Stokvel> findByStatusOrderByCreatedAtDesc(String status);
}
