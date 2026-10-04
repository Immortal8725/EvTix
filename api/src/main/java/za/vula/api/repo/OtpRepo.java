package za.vula.api.repo;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.OtpRecord;

public interface OtpRepo extends JpaRepository<OtpRecord, UUID> {
	Optional<OtpRecord> findTopByPhoneAndUsedFalseOrderByCreatedAtDesc(String phone);
	Optional<OtpRecord> findTopByPhoneOrderByCreatedAtDesc(String phone);
	long countByPhoneAndCreatedAtAfter(String phone, OffsetDateTime after);
}
