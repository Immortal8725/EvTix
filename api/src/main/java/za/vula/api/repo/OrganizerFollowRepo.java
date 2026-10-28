package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OrganizerFollow;

public interface OrganizerFollowRepo extends JpaRepository<OrganizerFollow, UUID> {
	Optional<OrganizerFollow> findByUserIdAndOrganizerId(UUID userId, UUID organizerId);
	long countByOrganizerId(UUID organizerId);
	List<OrganizerFollow> findByOrganizerId(UUID organizerId);
	boolean existsByUserIdAndOrganizerId(UUID userId, UUID organizerId);

	/** Batch: follower count per organiser, one grouped query. */
	@org.springframework.data.jpa.repository.Query("select f.organizerId, count(f) from OrganizerFollow f where f.organizerId in :ids group by f.organizerId")
	List<Object[]> countByOrganizerIds(@org.springframework.data.repository.query.Param("ids") java.util.Collection<UUID> ids);

	@org.springframework.data.jpa.repository.Query("select f.organizerId from OrganizerFollow f where f.userId = :userId and f.organizerId in :ids")
	List<UUID> organizerIdsFollowedBy(@org.springframework.data.repository.query.Param("userId") UUID userId, @org.springframework.data.repository.query.Param("ids") java.util.Collection<UUID> ids);
}
