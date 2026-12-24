package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.shop.WallAndRepostRules.PostAs;
import za.vula.api.shop.WallAndRepostRules.RepostTargetKind;

class WallAndRepostRulesTest {

	@Test
	void personalPostAsAlwaysStaysMemberEvenForShopOwnerAndOrganizer() {
		String badge = WallAndRepostRules.resolvePostAsBadge(
				PostAs.PERSONAL, "organizer", true, "CATERING", true);
		assertEquals("MEMBER", badge);
	}

	@Test
	void shopPostAsDerivesShopTypeBadgeAndBlocksNonOwner() {
		assertEquals(
				"CATERING",
				WallAndRepostRules.resolvePostAsBadge(PostAs.SHOP, "buyer", false, "CATERING", true));
		assertEquals(
				"SERVICES",
				WallAndRepostRules.resolvePostAsBadge(PostAs.SHOP, "buyer", false, "SERVICES", true));
		assertEquals(
				"SHOP",
				WallAndRepostRules.resolvePostAsBadge(PostAs.SHOP, "buyer", false, "FOOD_MENU", true));

		ApiException ex = assertThrows(
				ApiException.class,
				() -> WallAndRepostRules.resolvePostAsBadge(PostAs.SHOP, "buyer", false, null, false));
		assertEquals(403, ex.getStatus().value());
	}

	@Test
	void organizerPostAsRequiresOrganizerCapability() {
		assertEquals(
				"ORGANIZER",
				WallAndRepostRules.resolvePostAsBadge(PostAs.ORGANIZER, "organizer", false, null, false));
		assertEquals(
				"ORGANIZER",
				WallAndRepostRules.resolvePostAsBadge(PostAs.ORGANIZER, "buyer", true, null, false));

		ApiException ex = assertThrows(
				ApiException.class,
				() -> WallAndRepostRules.resolvePostAsBadge(PostAs.ORGANIZER, "buyer", false, "SHOP", true));
		assertEquals(403, ex.getStatus().value());
	}

	@Test
	void repostTargetValidationRequiresExactlyOneTarget() {
		UUID p = UUID.randomUUID();
		UUID s = UUID.randomUUID();
		UUID e = UUID.randomUUID();

		assertEquals(RepostTargetKind.POST, WallAndRepostRules.validateRepostTarget(p, null, null));
		assertEquals(RepostTargetKind.SHOP, WallAndRepostRules.validateRepostTarget(null, s, null));
		assertEquals(RepostTargetKind.EVENT, WallAndRepostRules.validateRepostTarget(null, null, e));

		assertThrows(ApiException.class, () -> WallAndRepostRules.validateRepostTarget(null, null, null));
		assertThrows(ApiException.class, () -> WallAndRepostRules.validateRepostTarget(p, s, null));
	}

	@Test
	void quoteSanitizationAndRolesMap() {
		assertEquals("", WallAndRepostRules.sanitizeQuote(null));
		assertEquals("Backup catering sorted!", WallAndRepostRules.sanitizeQuote("  Backup catering sorted!  "));
		String longText = "a".repeat(650);
		assertEquals(500, WallAndRepostRules.sanitizeQuote(longText).length());

		Map<String, Object> roles = WallAndRepostRules.buildRolesMap(true, false);
		assertEquals(true, roles.get("canPostPersonal"));
		assertEquals(true, roles.get("canPostAsShop"));
		assertEquals(false, roles.get("canPostAsOrganizer"));
	}

	@Test
	void parsePostAsHandlesAliasesAndRejectsUnknown() {
		assertNull(WallAndRepostRules.parsePostAs(null));
		assertNull(WallAndRepostRules.parsePostAs("   "));
		assertEquals(PostAs.PERSONAL, WallAndRepostRules.parsePostAs("personal"));
		assertEquals(PostAs.SHOP, WallAndRepostRules.parsePostAs("SHOP"));
		assertEquals(PostAs.ORGANIZER, WallAndRepostRules.parsePostAs("organiser"));
		assertThrows(ApiException.class, () -> WallAndRepostRules.parsePostAs("SUPERADMIN"));
	}
}
