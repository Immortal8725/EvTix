package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.Staff;

public interface StaffRepo extends JpaRepository<Staff, UUID> {
	List<Staff> findByEventId(UUID eventId);
	Optional<Staff> findByEventIdAndPhoneAndActiveTrue(UUID eventId, String phone);
}
