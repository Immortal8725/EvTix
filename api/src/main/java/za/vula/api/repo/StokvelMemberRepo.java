package za.vula.api.repo;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import za.vula.api.domain.StokvelMember;

public interface StokvelMemberRepo extends JpaRepository<StokvelMember, UUID> {
	List<StokvelMember> findByStokvelId(UUID stokvelId);
	Optional<StokvelMember> findByStokvelIdAndPhone(UUID stokvelId, String phone);
}
