package za.vula.api.blog;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.media.ImageStore;
import za.vula.api.repo.UserRepo;

/** Every blog write is checked on the server against the database role and the blog_writers grant. */
class BlogRoleTest {
	NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
	UserRepo users = mock(UserRepo.class);
	BlogService svc = new BlogService(db, users, mock(ImageStore.class));

	@AfterEach
	void clear() {
		SecurityContextHolder.clearContext();
	}

	private User signIn(String role, boolean granted) {
		User u = new User();
		u.setId(UUID.randomUUID());
		u.grantRole(role);
		u.setRole(role);
		when(users.findById(u.getId())).thenReturn(Optional.of(u));
		when(db.queryForObject(contains("blog_writers"), any(SqlParameterSource.class), eq(Integer.class))).thenReturn(granted ? 1 : 0);
		var au = new za.vula.api.security.AuthUser(u.getId(), role, null, null, null, null);
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(au, null, List.of()));
		return u;
	}

	@Test
	void buyersOrganisersAndAdminsCannotWrite() {
		for (String role : List.of("buyer", "organiser", "admin")) {
			signIn(role, false);
			assertThrows(ApiException.class, () -> svc.create(Map.of("title", "Hi")));
			assertThrows(ApiException.class, () -> svc.publish(UUID.randomUUID(), true));
			assertThrows(ApiException.class, () -> svc.delete(UUID.randomUUID()));
			assertThrows(ApiException.class, () -> svc.update(UUID.randomUUID(), Map.of()));
			assertFalse(svc.isWriter());
		}
		verify(db, never()).update(anyString(), any(SqlParameterSource.class));
	}

	@Test
	void grantedWritersAndSuperAdminsCanWrite() {
		signIn("buyer", true);
		assertTrue(svc.isWriter());
		signIn("super_admin", false);
		assertTrue(svc.isWriter());
	}

	@Test
	void onlySuperAdminsCanGrantTheWriterRole() {
		signIn("admin", false);
		assertThrows(ApiException.class, () -> svc.grant("0821234567", true));
		signIn("buyer", true);
		assertThrows(ApiException.class, () -> svc.grant("0821234567", true));
		assertThrows(ApiException.class, svc::writers);
		verify(db, never()).update(anyString(), any(SqlParameterSource.class));
	}

	@Test
	void superAdminCanGrant() {
		signIn("super_admin", false);
		User t = new User();
		t.setId(UUID.randomUUID());
		when(users.findByPhone(anyString())).thenReturn(Optional.of(t));
		assertEquals(true, svc.grant("0821234567", true).get("blogWriter"));
		verify(db).update(contains("INSERT INTO blog_writers"), any(SqlParameterSource.class));
	}
}
