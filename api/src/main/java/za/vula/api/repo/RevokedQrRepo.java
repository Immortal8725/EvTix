package za.vula.api.repo;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.RevokedQrSeed;

public interface RevokedQrRepo extends JpaRepository<RevokedQrSeed, UUID> {
	boolean existsByTicketIdAndQrSeed(UUID ticketId, String qrSeed);
}
