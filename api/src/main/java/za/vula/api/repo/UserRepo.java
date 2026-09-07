package za.vula.api.repo;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.User;

public interface UserRepo extends JpaRepository<User, UUID> {
	Optional<User> findByPhone(String phone);
	Optional<User> findByReferralCodeIgnoreCase(String referralCode);
	boolean existsByReferralCodeIgnoreCase(String referralCode);
}
