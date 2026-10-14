package za.vula.api.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import za.vula.api.domain.Staff;

class RoleFixesTest {
	private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

	@Test
	void serverErrorsAreNotSignInErrors() {
		assertEquals(400, handler.badInput(new IllegalArgumentException("Invalid UUID string: x")).getStatusCode().value());
		assertEquals(400, handler.integrity(new DataIntegrityViolationException("not-null")).getStatusCode().value());
		assertEquals(500, handler.unexpected(new IllegalStateException("boom")).getStatusCode().value());
		assertEquals(404, handler.handle(ApiException.notFound("Event not found")).getStatusCode().value());
	}

	@Test
	void staffJsonNeverCarriesPinHash() throws Exception {
		Staff s = new Staff();
		s.setPinHash("$2a$10$secret");
		s.setPhone("0820000000");
		String json = new ObjectMapper().findAndRegisterModules().writeValueAsString(s);
		assertFalse(json.contains("pinHash"), json);
		assertFalse(json.contains("secret"), json);
	}
}
