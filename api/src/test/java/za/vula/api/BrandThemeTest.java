package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import za.vula.api.brand.BrandTheme;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;

class BrandThemeTest {
	@Test
	void profileThemeDefaultsToGoldAndKeepsNavy() {
		User user = new User();
		assertEquals(BrandTheme.GOLD, user.getTheme());
		assertEquals(BrandTheme.GOLD, BrandTheme.orGold(user.getTheme()));

		user.setTheme(BrandTheme.canonical("Navy"));
		assertEquals(BrandTheme.NAVY, user.getTheme());
		assertEquals(BrandTheme.NAVY, BrandTheme.orGold(user.getTheme()));
		assertEquals(null, BrandTheme.canonical(null));
		assertEquals(null, BrandTheme.canonical("  "));
		assertEquals(BrandTheme.GOLD, BrandTheme.orGold(null));
	}

	@Test
	void unknownThemeIsRejected() {
		ApiException error = assertThrows(ApiException.class, () -> BrandTheme.canonical("blue"));
		assertEquals("Theme is gold or navy", error.getMessage());
	}
}
