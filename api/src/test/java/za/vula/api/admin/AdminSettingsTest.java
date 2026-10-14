package za.vula.api.admin;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class AdminSettingsTest {
	@Test
	void settingValidation() {
		assertDoesNotThrow(() -> AdminService.validateSetting("fee_percentage", "0.03"));
		assertThrows(RuntimeException.class, () -> AdminService.validateSetting("fee_percentage", "0.5"));
		assertThrows(RuntimeException.class, () -> AdminService.validateSetting("admin_refund_limit", "-1"));
		assertThrows(RuntimeException.class, () -> AdminService.validateSetting("payout_rolling_hours", "abc"));
		assertThrows(RuntimeException.class, () -> AdminService.validateSetting("fee_fixed", "free"));
		assertDoesNotThrow(() -> AdminService.validateSetting("countries", "ZA,NG,KE"));
	}

	@Test
	void onlyKnownSettingsAreEditable() {
		assertTrue(AdminService.SETTING_KEYS.contains("admin_refund_limit"));
		assertFalse(AdminService.SETTING_KEYS.contains("jwt_secret"));
		assertFalse(AdminService.SETTING_KEYS.contains("peach_bearer"));
	}
}
