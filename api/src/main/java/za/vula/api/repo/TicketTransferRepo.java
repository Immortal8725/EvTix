package za.vula.api.repo;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.TicketTransfer;

public interface TicketTransferRepo extends JpaRepository<TicketTransfer, UUID> {
	Optional<TicketTransfer> findByToken(String token);
	Optional<TicketTransfer> findByTicketIdAndStatus(UUID ticketId, String status);
}
