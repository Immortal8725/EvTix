package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import za.vula.api.domain.Attendance;

public interface AttendanceRepo extends JpaRepository<Attendance, UUID> {
	Optional<Attendance> findByEventIdAndUserIdAndSessionIdIsNull(UUID eventId, UUID userId);

	Optional<Attendance> findByEventIdAndUserIdAndSessionId(UUID eventId, UUID userId, UUID sessionId);

	List<Attendance> findBySessionId(UUID sessionId);

	List<Attendance> findByEventId(UUID eventId);

	List<Attendance> findByEventIdAndUserIdOrderByCheckedInAtAsc(UUID eventId, UUID userId);

	/** POPIA: raw coordinates are kept for 30 days at most; the flag and distance stay. */
	@Modifying
	@Query("update Attendance a set a.lat = null, a.lng = null where a.lat is not null and a.checkedInAt < :before")
	int clearCoordinatesBefore(@Param("before") OffsetDateTime before);
}
