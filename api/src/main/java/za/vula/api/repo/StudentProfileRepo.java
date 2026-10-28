package za.vula.api.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.StudentProfile;

public interface StudentProfileRepo extends JpaRepository<StudentProfile, UUID> {
	Optional<StudentProfile> findByInstitutionAndStudentNumber(String institution, String studentNumber);

	List<StudentProfile> findByStudentNumber(String studentNumber);

	List<StudentProfile> findByUserIdIn(Collection<UUID> userIds);
}
