package za.vula.api.repo;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.StudentCard;

public interface StudentCardRepo extends JpaRepository<StudentCard, UUID> {
	Optional<StudentCard> findByCardHash(String cardHash);

	@org.springframework.data.jpa.repository.Modifying
	long deleteByUserId(UUID userId);
}
