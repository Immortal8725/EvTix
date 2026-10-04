package za.vula.api.security;

import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.context.SecurityContextHolder;
import za.vula.api.common.ApiException;

public record AuthUser(UUID id, String role, String phone, UUID staffId, UUID eventId, String gate) {
	public static AuthUser current() {
		var auth = SecurityContextHolder.getContext().getAuthentication();
		if (auth == null || !(auth.getPrincipal() instanceof AuthUser user)) {
			throw ApiException.unauthorized("Sign in to continue");
		}
		return user;
	}

	public static Optional<AuthUser> optional() {
		var auth = SecurityContextHolder.getContext().getAuthentication();
		if (auth == null || !(auth.getPrincipal() instanceof AuthUser user)) {
			return Optional.empty();
		}
		return Optional.of(user);
	}

	public boolean isAdmin() {
		return "admin".equalsIgnoreCase(role);
	}

	public boolean isStaff() {
		return AccessPolicy.isGateStaff(role);
	}
}
