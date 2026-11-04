package za.vula.api.repo;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.GroupBooking;

public interface GroupBookingRepo extends JpaRepository<GroupBooking, UUID> {
	List<GroupBooking> findTop200ByStatusInAndPaymentDeadlineBeforeOrderByPaymentDeadlineAsc(
			java.util.Collection<String> statuses, java.time.OffsetDateTime before);
	List<GroupBooking> findByLeaderUserIdOrderByCreatedAtDesc(UUID leaderUserId);
}
