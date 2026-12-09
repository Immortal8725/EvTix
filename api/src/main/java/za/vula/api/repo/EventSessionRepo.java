package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import za.vula.api.domain.EventSession;

public interface EventSessionRepo extends JpaRepository<EventSession, UUID> {
	List<EventSession> findByEventIdOrderByStartsAtAsc(UUID eventId);
	boolean existsByEventIdAndStartsAt(UUID eventId, OffsetDateTime startsAt);
	void deleteByEventId(UUID eventId);

	List<EventSession> findByEventIdAndStartsAtAfterOrderByStartsAtAsc(UUID eventId, OffsetDateTime after);

	@Query("select s from EventSession s where s.eventId in :ids and s.status = 'scheduled' and s.endsAt >= :now and s.startsAt < :horizon order by s.startsAt")
	List<EventSession> upcoming(@Param("ids") java.util.Collection<UUID> ids,
			@Param("now") OffsetDateTime now, @Param("horizon") OffsetDateTime horizon);

	/** Sessions open for check-in around "now" (doors open early, late-comers allowed). */
	@Query("select s from EventSession s where s.eventId = :eventId and s.status = 'scheduled' and s.startsAt <= :openBy and s.endsAt >= :closeAfter order by s.startsAt")
	List<EventSession> running(@Param("eventId") UUID eventId, @Param("openBy") OffsetDateTime openBy, @Param("closeAfter") OffsetDateTime closeAfter);

	@Query("select s from EventSession s where s.eventId in :ids and s.status = 'scheduled' and s.startsAt >= :from and s.startsAt < :to order by s.startsAt")
	List<EventSession> between(@Param("ids") java.util.Collection<UUID> ids, @Param("from") OffsetDateTime from, @Param("to") OffsetDateTime to);

	@Query("select e.id from Event e where e.repeatRule <> 'none' and e.status in ('published', 'draft')")
	List<UUID> seriesEventIds();
}
