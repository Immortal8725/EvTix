package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import za.vula.api.service.StaffPin;

class StaffPinTest {
	@Test
	void gatePinsAreFourToEightDigits() {
		assertTrue(StaffPin.valid("1234"));
		assertTrue(StaffPin.valid("12345678"));
		assertFalse(StaffPin.valid("123"));
		assertFalse(StaffPin.valid("123456789"));
		assertFalse(StaffPin.valid("12a4"));
		assertFalse(StaffPin.valid(""));
		assertFalse(StaffPin.valid(null));
	}
}
