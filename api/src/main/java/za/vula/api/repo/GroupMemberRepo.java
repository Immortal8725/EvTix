package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.GroupMember;

public interface GroupMemberRepo extends JpaRepository<GroupMember, UUID> {
	List<GroupMember> findByGroupBookingId(UUID groupBookingId);
	Optional<GroupMember> findByIdAndGroupBookingId(UUID id, UUID groupBookingId);
	Optional<GroupMember> findByOrderId(UUID orderId);
}
