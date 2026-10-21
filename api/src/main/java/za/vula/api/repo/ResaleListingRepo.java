package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.ResaleListing;

public interface ResaleListingRepo extends JpaRepository<ResaleListing, UUID> {
	List<ResaleListing> findByStatusOrderByCreatedAtDesc(String status);
	List<ResaleListing> findByEventIdAndStatus(UUID eventId, String status);
	List<ResaleListing> findBySellerIdOrderByCreatedAtDesc(UUID sellerId);
	Optional<ResaleListing> findByTicketIdAndStatus(UUID ticketId, String status);
	List<ResaleListing> findByTicketTypeIdAndStatus(UUID ticketTypeId, String status);
}
