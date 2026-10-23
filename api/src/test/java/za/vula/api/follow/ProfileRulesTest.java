package za.vula.api.follow;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class ProfileRulesTest {
	@Test
	void socialsOnlyOnTheirOwnHosts() {
		var s = ProfileRules.socials(Map.of("instagram", "https://instagram.com/azantix", "website", "https://azantix.co.za"));
		assertEquals("https://instagram.com/azantix", s.get("instagram"));
		assertThrows(ApiException.class, () -> ProfileRules.socials(Map.of("instagram", "https://evil.com/x")));
		assertThrows(ApiException.class, () -> ProfileRules.socials(Map.of("website", "javascript:alert(1)")));
		assertEquals(s, ProfileRules.decodeSocials(ProfileRules.encodeSocials(s)));
	}

	@Test
	void genresAndBioLimits() {
		assertThrows(ApiException.class, () -> ProfileRules.genres(List.of("a", "b", "c", "d", "e", "f", "g")));
		assertThrows(ApiException.class, () -> ProfileRules.bio("x".repeat(1501)));
		assertThrows(ApiException.class, () -> ProfileRules.name(" "));
	}
}
