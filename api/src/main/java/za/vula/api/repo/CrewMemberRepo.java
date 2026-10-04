package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.CrewMember;

public interface CrewMemberRepo extends JpaRepository<CrewMember, UUID> {
	Optional<CrewMember> findByUserId(UUID userId);
	List<CrewMember> findByStatusOrderByCreatedAtDesc(String status);
}
